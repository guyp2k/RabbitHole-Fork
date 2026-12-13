# Rabbit Hole on a TV

`/tv` is a ten-foot version of Rabbit Hole for a television: big type, the remote's D-pad to move around, OK to press, and the media keys to control playback. It works for Roon zones and Lyrion players. Open `http://<server>:3777/tv` in any TV browser, or install the small [Android TV app](../android-tv/README.md), which opens it full screen and keeps the screen on while music plays.

All screenshots here use made-up artists, albums and rooms.

![Now Playing](screenshots/tv-now-playing.jpg)

## Now Playing

- Album art, title, artist and album. The album art also fills the background, blurred, and the next track slides in when the song changes.
- The source format. On Roon it comes from Roon's own signal path while the zone plays: format, sample rate and bit depth, channels, bitrate and where the file comes from, the chain (Roon → zone → device → output), and Roon's grade (Lossless, Enhanced, High Quality, Low Quality) with any processing steps and clipping. On Lyrion it comes from Lyrion's own track data: format, sample rate and bit depth, bitrate and source.
- For HQPlayer zones, the signal path (Roon → zone → HQPlayer → output rate) with the filter, shaper, speed, GPU and clip count.
- **Up Next** shows the next track, how many are queued and the time left. Press **OK** on it to open the queue.
- A waveform seek bar when the track is a file the server can read, otherwise a plain bar with the reason underneath.
- Previous, Play/Pause, Stop and Next, and volume - and + for zones that have a volume control. A zone with fixed volume (for example a DAC into a preamp) shows a speaker, a solid bar and a lock instead.
- The header has Roon / Lyrion, Now Playing / Browse, Search, Settings (⚙), the zone or player, the weather and the clock. The Rabbit Hole record in the corner spins while music plays.

### Queue

![Queue](screenshots/tv-queue.jpg)

The queue opens as a panel on the right, with art, artist and length for each track. **OK** plays from that track, **Back** closes the panel.

### Zone or player

![Zone menu](screenshots/tv-rooms.jpg)

The button next to Settings picks the Roon zone or Lyrion player. Each TV remembers its own choice.

## Browse

![Browse Albums](screenshots/tv-browse-albums.jpg)

| Section | What it shows |
|---------|---------------|
| Search | Your Roon albums by title or artist. Type with the D-pad keyboard on screen (results update when you pause), the TV's own keyboard, or say "search ..." into a remote whose mic goes to Home Assistant |
| Albums | Your Roon library, narrowed to one of your Roon storage libraries (Library chip, remembered on the TV), sorted by Added, Artist, Title, Released, Most Played or Random, filtered by Favorites, Added 30 Days or Unplayed 90 Days |
| Recently Played, Most Played, Daily Picks | Rabbit Hole's album shelves |
| Playlists | Your Roon playlists, each with the cover of its first track |
| TIDAL | Your TIDAL mixes and playlists, with their covers |
| Radio | Roon's live radio |
| Queue | The full queue of the zone on screen |

Lyrion has Search (every Lyrion source), Home, Sources and Queue.

Press **OK** on an album or playlist for **Play Now**, **Play Next** or **Add to Queue**. Albums also offer **Start Radio**.

![Roon playlists](screenshots/tv-browse-playlists.jpg)

![TIDAL](screenshots/tv-browse-tidal.jpg)

## Settings

![Settings](screenshots/tv-settings.jpg)

The ⚙ button opens **Settings**:

- **Theme**: the same themes as the web page. The logo in the corner opens this menu too.
- **Idle Screen**: Off, 1, 3, 5, 10 or 15 minutes (default 3). After that long without a remote press on Now Playing, the screen shows only the album art, the song, a large clock and the weather. Any key brings the controls back. Each TV keeps its own setting.

![Idle screen](screenshots/tv-idle.jpg)

## Lyrion

![Lyrion](screenshots/tv-lyrion.jpg)

The same screen drives Lyrion players: Now Playing, the queue, Browse (Search, Home, Sources, Queue) and the volume.

## Voice

With a remote whose mic goes to Home Assistant Assist (set up in Home Assistant), say "search ..." to open Search with those words, or "play ..." to play the best matching album from your Roon library on the zone the TV shows. Home Assistant sends the words to `POST /api/tv/voice` with `{"query": "...", "tv": "<TV IPv4 address>", "action": "search" or "play"}`.

## Remote

| Key | Does |
|-----|------|
| D-pad | Moves between controls. The cursor stays where you leave it |
| OK | Presses the focused control |
| Play/pause, next, previous, stop | Control the zone or player on screen |
| Fast forward, rewind | Skip 10 seconds forward or back. The seek bar itself cannot be selected with the D-pad |
| Back | Closes a menu, leaves a folder, returns from Browse to Now Playing, then leaves the app |
| Menu (Android app) | Changes the server address |

## Weather

The weather by the clock comes from [Open-Meteo](https://open-meteo.com/) and needs `WEATHER_LATITUDE` and `WEATHER_LONGITUDE` in the server's `.env`. See [TV in the README](../README.md#tv) for all the settings.
