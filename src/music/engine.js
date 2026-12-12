
const { spawn } = require("node:child_process");

const {
  joinVoiceChannel,
  entersState,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  StreamType,
  NoSubscriberBehavior
} = require("@discordjs/voice");

// ========================================
// SXXMUSIC CONFIGURATION
// ========================================

const YTDLP = process.env.YTDLP_PATH || "yt-dlp";
const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";

const queues = new Map();

// Search cache: 5 minutes, maximum 100 entries.
const searchCache = new Map();
const SEARCH_CACHE_TTL = 5 * 60 * 1000;
const SEARCH_CACHE_LIMIT = 100;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be"
]);

// ========================================
// MESSAGE HELPER
// ========================================

function sendMessage(channel, content) {
  if (!channel) return;

  channel.send(content).catch(error => {
    console.error("[SXXMusic Message]", error.message);
  });
}

// ========================================
// PROCESS CLEANUP
// ========================================

function stopProcesses(queue) {
  const children = queue.children || [];

  queue.children = [];

  for (const child of children) {
    if (
      child &&
      child.exitCode === null &&
      !child.killed
    ) {
      try {
        child.kill();
      } catch (error) {
        console.error("[SXXMusic Cleanup]", error.message);
      }
    }
  }
}

// ========================================
// YOUTUBE URL DETECTION
// ========================================

function isYouTubeUrl(value) {
  try {
    const parsed = new URL(value);

    return (
      ["http:", "https:"].includes(parsed.protocol) &&
      YOUTUBE_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

// ========================================
// YOUTUBE SEARCH WITH CACHE
// ========================================

function searchTrack(query) {
  query = String(query || "").trim();

  if (!query) {
    return Promise.reject(
      new Error("Enter a song name or YouTube URL.")
    );
  }

  // Preserve video ID case in direct URLs.
  const cacheKey = isYouTubeUrl(query)
    ? query
    : query.toLowerCase();

  const cached = searchCache.get(cacheKey);

  if (cached) {
    // Reuse an in-progress identical search.
    if (cached.promise) {
      return cached.promise;
    }

    // Reuse a valid cached result.
    if (cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.track);
    }

    searchCache.delete(cacheKey);
  }

  const entry = {
    track: null,
    promise: null,
    expiresAt: 0
  };

  const request = searchTrackUncached(query)
    .then(track => {
      entry.track = track;
      entry.promise = null;
      entry.expiresAt = Date.now() + SEARCH_CACHE_TTL;

      return track;
    })
    .catch(error => {
      if (searchCache.get(cacheKey) === entry) {
        searchCache.delete(cacheKey);
      }

      throw error;
    });

  entry.promise = request;
  searchCache.set(cacheKey, entry);

  // Keep the cache limited.
  while (searchCache.size > SEARCH_CACHE_LIMIT) {
    const oldestKey = searchCache.keys().next().value;
    searchCache.delete(oldestKey);
  }

  return request;
}

// ========================================
// YOUTUBE SEARCH / URL RESOLUTION
// ========================================

function searchTrackUncached(query) {
  return new Promise((resolve, reject) => {
    const directUrl = isYouTubeUrl(query);

    if (/^https?:\/\//i.test(query) && !directUrl) {
      return reject(
        new Error("Only YouTube links are supported.")
      );
    }

    const source = directUrl
      ? query
      : `ytsearch1:${query}`;

    const args = [
      "--js-runtimes", "node",
      "--no-warnings",
      "--no-progress",
      "--skip-download",
      "--dump-single-json"
    ];

    if (directUrl) {
      // Play the linked video only, not its playlist.
      args.push("--no-playlist");
    } else {
      // Search one YouTube result.
      args.push(
        "--flat-playlist",
        "--playlist-end", "1"
      );
    }

    args.push(source);

    const child = spawn(YTDLP, args, {
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    function finish(error, result) {
      if (settled) return;

      settled = true;

      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    }

    child.stdout.on("data", chunk => {
      stdout += chunk.toString();

      if (stdout.length > 8 * 1024 * 1024) {
        child.kill();

        finish(
          new Error("YouTube search result was too large.")
        );
      }
    });

    child.stderr.on("data", chunk => {
      stderr = (
        stderr + chunk.toString()
      ).slice(-4000);
    });

    child.once("error", error => {
      finish(
        new Error(`Could not start yt-dlp: ${error.message}`)
      );
    });

    child.once("close", code => {
      if (settled) return;

      if (code !== 0) {
        return finish(
          new Error(
            stderr.trim() ||
            `yt-dlp exited with code ${code}`
          )
        );
      }

      try {
        const data = JSON.parse(stdout);

        const item = Array.isArray(data.entries)
          ? data.entries.find(entry => entry)
          : data;

        if (!item) {
          throw new Error("No YouTube video was found.");
        }

        const videoUrl =
          item.webpage_url ||
          item.original_url ||
          (
            typeof item.url === "string" &&
            /^https?:\/\//i.test(item.url)
              ? item.url
              : null
          ) ||
          (
            item.id
              ? `https://www.youtube.com/watch?v=${item.id}`
              : null
          ) ||
          (directUrl ? query : null);

        if (!videoUrl) {
          throw new Error("Could not resolve video URL.");
        }

        finish(null, {
          title: item.title || query,
          url: videoUrl,
          duration: item.duration || null,
          uploader: item.uploader || item.channel || "Unknown"
        });

      } catch (error) {
        finish(error);
      }
    });
  });
}

// ========================================
// CREATE OR GET QUEUE
// ========================================

async function getOrCreateQueue(message, voiceChannel) {
  const guildId = message.guild.id;

  let queue = queues.get(guildId);

  // Reuse existing connection.
  if (
    queue &&
    queue.connection.state.status !== VoiceConnectionStatus.Destroyed
  ) {
    if (queue.voiceChannelId !== voiceChannel.id) {
      throw new Error(
        "I'm already playing in another voice channel."
      );
    }

    queue.textChannel = message.channel;

    return queue;
  }

  // Check bot permissions.
  const permissions = voiceChannel.permissionsFor(
    message.client.user
  );

  if (
    !permissions ||
    !permissions.has(["Connect", "Speak"])
  ) {
    throw new Error(
      "I need Connect and Speak permissions."
    );
  }

  // Create audio player.
  const player = createAudioPlayer({
    behaviors: {
      noSubscriber: NoSubscriberBehavior.Pause
    }
  });

  // Automatically join voice channel.
  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId,
    adapterCreator: message.guild.voiceAdapterCreator,
    selfDeaf: true
  });

  queue = {
    guildId,
    voiceChannelId: voiceChannel.id,

    connection,
    player,

    textChannel: message.channel,

    tracks: [],
    current: null,

    children: [],

    starting: false,
    stopping: false
  };

  queues.set(guildId, queue);

  connection.subscribe(player);

  // ======================================
  // AUDIO PLAYER EVENTS
  // ======================================

  player.on(AudioPlayerStatus.Idle, () => {
    stopProcesses(queue);

    queue.current = null;
    queue.starting = false;

    if (!queue.stopping) {
      playNext(queue).catch(error => {
        console.error("[SXXMusic Queue]", error);
      });
    }
  });

  player.on("error", error => {
    console.error("[SXXMusic Player]", error);

    sendMessage(
      queue.textChannel,
      "⚠️ An audio playback error occurred."
    );

    // Let the Idle event advance the queue.
    if (!queue.stopping) {
      queue.player.stop(true);
    }
  });

  connection.on("error", error => {
    console.error("[SXXMusic Voice]", error);
  });

  // Wait for voice connection.
  try {
    await entersState(
      connection,
      VoiceConnectionStatus.Ready,
      20000
    );

  } catch (error) {
    queues.delete(guildId);
    connection.destroy();

    throw new Error(
      "Could not connect to your voice channel."
    );
  }

  return queue;
}

// ========================================
// PLAY NEXT TRACK
// ========================================

async function playNext(queue) {
  if (
    queue.starting ||
    queue.current ||
    queue.tracks.length === 0 ||
    queue.stopping
  ) {
    return;
  }

  const track = queue.tracks.shift();

  queue.current = track;
  queue.starting = true;

  try {
    // ====================================
    // START YT-DLP
    // ====================================

    const yt = spawn(
      YTDLP,
      [
        "--js-runtimes", "node",
        "--no-warnings",
        "--no-progress",
        "--no-playlist",
        "-f", "bestaudio/best",
        "-o", "-",
        track.url
      ],
      {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"]
      }
    );

    // ====================================
    // START FFMPEG
    // ====================================

    const ffmpeg = spawn(
      FFMPEG,
      [
        "-hide_banner",
        "-loglevel", "error",

        "-probesize", "64k",
        "-analyzeduration", "0",

        "-i", "pipe:0",
        "-vn",

        "-acodec", "pcm_s16le",
        "-ar", "48000",
        "-ac", "2",

        "-f", "s16le",
        "pipe:1"
      ],
      {
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"]
      }
    );

    queue.children = [yt, ffmpeg];

    let ytError = "";
    let ffmpegError = "";
    let failureReported = false;

    // ====================================
    // CAPTURE ERRORS
    // ====================================

    yt.stderr.on("data", chunk => {
      ytError = (
        ytError + chunk.toString()
      ).slice(-3000);
    });

    ffmpeg.stderr.on("data", chunk => {
      ffmpegError = (
        ffmpegError + chunk.toString()
      ).slice(-3000);
    });

    // ====================================
    // HANDLE STREAM FAILURE
    // ====================================

    function fail(error) {
      if (
        failureReported ||
        queue.current !== track
      ) {
        return;
      }

      failureReported = true;

      console.error(
        "[SXXMusic Stream]",
        error.message
      );

      sendMessage(
        queue.textChannel,
        `❌ Could not play **${track.title}**. Check PowerShell for details.`
      );

      stopProcesses(queue);

      queue.current = null;
      queue.starting = false;

      // Stop active audio or advance if already idle.
      if (queue.player.state.status !== AudioPlayerStatus.Idle) {
        queue.player.stop(true);
      } else if (!queue.stopping) {
        setImmediate(() => {
          playNext(queue).catch(console.error);
        });
      }
    }

    yt.once("error", fail);
    ffmpeg.once("error", fail);

    yt.once("close", code => {
      if (
        code !== 0 &&
        queue.current === track
      ) {
        fail(
          new Error(
            ytError || `yt-dlp exited with code ${code}`
          )
        );
      }
    });

    ffmpeg.once("close", code => {
      if (
        code !== 0 &&
        queue.current === track
      ) {
        fail(
          new Error(
            ffmpegError || `FFmpeg exited with code ${code}`
          )
        );
      }
    });

    ffmpeg.stdin.on("error", error => {
      if (
        error.code !== "EPIPE" &&
        queue.current === track
      ) {
        fail(error);
      }
    });

    // Connect yt-dlp to FFmpeg.
    yt.stdout.pipe(ffmpeg.stdin);

    // ====================================
    // CREATE DISCORD AUDIO RESOURCE
    // ====================================

    const resource = createAudioResource(
      ffmpeg.stdout,
      {
        inputType: StreamType.Raw,
        metadata: track
      }
    );

    // No inline volume reduction.
    queue.player.play(resource);

    queue.starting = false;

    sendMessage(
      queue.textChannel,
      `▶️ Now playing: **${track.title}**`
    );

  } catch (error) {
    console.error("[SXXMusic Playback]", error);

    stopProcesses(queue);

    queue.current = null;
    queue.starting = false;

    sendMessage(
      queue.textChannel,
      `❌ Playback failed: ${error.message}`
    );

    if (!queue.stopping) {
      playNext(queue).catch(console.error);
    }
  }
}

// ========================================
// GET QUEUE
// ========================================

function getQueue(guildId) {
  return queues.get(guildId);
}

// ========================================
// EXPORTS
// ========================================

module.exports = {
  searchTrack,
  getOrCreateQueue,
  playNext,
  getQueue,
  queues
};
