# Eternal Beats

A prefix-command Discord music bot for the **Eternal Unity** server.

## Requirements

- Node.js 20.18.0 or newer
- `yt-dlp` available in your system PATH
- `ffmpeg` available in your system PATH
- A Discord application and bot token

## Setup

1. Install Node.js, yt-dlp, and FFmpeg.
2. Copy `.env.example` to `.env`.
3. Put your bot token in `DISCORD_TOKEN` and your Discord application ID in `CLIENT_ID`.
4. Install dependencies:

   ```bash
   npm install
   ```

5. Start the bot:

   ```bash
   npm start
   ```

## Commands

Prefix: `;`

- `;play <song or YouTube URL>`
- `;pause`
- `;resume`
- `;skip`
- `;stop`
- `;queue`
- `;clear [1-100]` — deletes recent messages (requires Manage Messages)
- `;help`
- `;ping`

## Discord Developer Portal

Enable the **Message Content Intent** and **Server Members/Voice State** access as required by the bot.
Invite the bot with the minimum permissions needed for text messages and voice playback. The `;clear` command also needs **Manage Messages**.

## Important

- Never upload your real `.env` file or share your bot token.
- GitHub stores the source code; it does not run the bot 24/7.
- The bot uses external `yt-dlp` and `ffmpeg` executables; installing the npm packages alone is not enough.
