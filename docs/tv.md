# Rabbit Hole on a TV

`/tv` is a ten-foot version of Rabbit Hole for a television: big type, the remote's D-pad to move around, OK to press, and the media keys to control playback. It works for Roon zones and Lyrion players. Open `http://<server>:3777/tv` in any TV browser, or install the small [Android TV app](../android-tv/README.md), which opens it full screen and keeps the screen on while music plays.

All screenshots here use made-up artists, albums and rooms.

![Now Playing](screenshots/tv-now-playing.jpg)

## Now Playing

- Album art, title, artist and album. The album art also fills the background, blurred, and the next track slides in when the song changes.
- The source format. On Roon it comes from Roon's own signal path while the zone plays: format, sample rate and bit depth, channels and bitrate, the chain led by where Roon says the track comes from (Library, TIDAL, Qobuz → Roon → zone → device → output), and Roon's grade (Lossless, Enhanced, High Quality, Low Quality) with any processing steps and clipping. On Lyrion it comes from Lyrion's own track data: format, sample rate and bit depth, bitrate and source.
- A coloured badge with the file type in front of the quality: a full waveform for lossless (FLAC, ALAC, WAV, AIFF, WavPack, APE), dots for DSD (DSF, DFF), a squashed waveform for lossy (MP3, AAC, OGG, Opus, WMA), and MQA when Roon or Lyrion reports it. An unknown type has no badge.
- For HQPlayer zones, the signal path (source → Roon → zone → HQPlayer → output rate; the source comes from Roon's signal path, and is left out if Roon does not answer) with the filter, shaper, speed, GPU and clip count.
- The last chip of the chain names the rate reaching the device (44.1 kHz, 352.8 kHz, DSD64 to DSD512; on Roon zones the output name, such as Analog, only when the rate is not known) and lights like a DAC LED for it: yellow for PCM up to 48 kHz, white for higher PCM, cyan for DSD64 and DSD128, red for DSD256 and up. The rate is HQPlayer's output on HQPlayer zones, the file's rate on other Roon zones when Roon's signal path converts nothing (no LED when it resamples or converts DSD/PCM), and the file's rate Lyrion reports on Lyrion players.
- For rooms that play through HQPlayer, the **HQPlayer** chip is a button. Press **OK** on it to pick a saved HQPlayer profile; press **Up** from the controls to reach it. See [HQPlayer profile](#hqplayer-profile).

![Now Playing on a Roon zone: format chips, the chain Roon, Study, AV Receiver, HDMI and a green Lossless grade](screenshots/tv-now-playing-roon.jpg)
- **Up Next** shows the next track, how many are queued and the time left. Press **OK** on it to open the queue.
- A waveform seek bar when the track is a file the server can read, otherwise a plain bar with the reason underneath.
- Previous, Play/Pause, Stop and Next, and volume - and + for zones that have a volume control. A zone with fixed volume (for example a DAC into a preamp) shows a speaker, a solid bar and a lock instead.
- The header has Roon / Lyrion, Now Playing / Browse, Search, Settings (⚙), the zone or player, the weather and the clock. The Rabbit Hole record in the corner spins while music plays.

### HQPlayer profile

![The HQPlayer Profile list: the active profile, another one selected, and one greyed out because its DAC is off](screenshots/tv-profiles.jpg)

**OK** on the **HQPlayer** chip lists the profiles saved in HQPlayer. A profile whose DAC is off is greyed out. If music plays, the TV asks before it stops it:

![Stop the Music? Keep Playing or Switch To Lounge MGa DSD256](screenshots/tv-profile-confirm.jpg)

Setup, automatic switching and what to know about volume are in [HQPlayer profiles](FEATURES.md#hqplayer-profiles).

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
| Search | Albums by title or artist: your Roon library first, then From TIDAL (up to 24 albums you do not already own whose artist or title has every word you searched as a whole word, that artist's own albums first). Type with the D-pad keyboard on screen (results update when you pause), the TV's own keyboard, or say "search ..." into a remote whose mic goes to Home Assistant |
| Albums | Your Roon library, narrowed to one of your Roon storage libraries (Library chip, remembered on the TV), sorted by Added, Artist, Title, Released, Most Played or Random, filtered by Favorites, Added 30 Days or Unplayed 90 Days |
| Recently Played, Most Played, Daily Picks | Rabbit Hole's album shelves |
| Playlists | Your Roon playlists, each with the cover of its first track |
| TIDAL | Your TIDAL mixes and playlists, with their covers |
| Radio | Roon's live radio |
| Queue | The full queue of the zone on screen |

Lyrion has Search (every Lyrion source), Home, Sources and Queue.

### Search

![Search with the on-screen keyboard: "mira" typed, two albums found](screenshots/tv-search.jpg)

Press **Down** from the search box to reach the keyboard: A to Z, 0 to 9, Space, Delete and Clear. Each **OK** types a key, and the results update once you stop typing. You can also search by voice (see [Voice](#voice)).

A TIDAL album offers Play Now, Play Next and Add to Queue. Start Radio is for library albums only. A search shows the first 60 library matches; type more words to narrow it. If TIDAL does not answer, the screen says so and shows your library only. If nothing in your library matches the words, Rabbit Hole asks Roon for the closest artist you own; when the name is only a letter or two off (a misheard "Led Zepplin"), it searches that artist instead and says "Showing results for ...". A leading "artist" or "album" in what you say is ignored.

### Library

![The Library menu on Albums: All Libraries and each Roon storage library with its album count](screenshots/tv-library.jpg)

**Library** on the Albums toolbar narrows Albums to one of your Roon storage libraries (for example Lossless, Hi-Res, SACD or DTS). Each TV remembers its choice.

Press **OK** on an album or playlist for **Play Now**, **Play Next** or **Add to Queue**. Albums also offer **Start Radio**.

![Roon playlists](screenshots/tv-browse-playlists.jpg)

![TIDAL](screenshots/tv-browse-tidal.jpg)

## Settings

![Settings](screenshots/tv-settings.jpg)

The ⚙ button opens **Settings**:

- **Theme**: the same themes as the web page. The logo in the corner opens this menu too.
- **Idle Screen**: Off, 1, 3, 5, 10 or 15 minutes (default 3). After that long without a remote press on Now Playing, the screen shows only the album art, the song, a large clock and the weather. Any key brings the controls back. Each TV keeps its own setting.
- **Artist Art**: the photo and logo of the artist playing. Shown when the server has it set up. See [Artist art](#artist-art).
- **Lyrics**: On or Off (default Off). See [Lyrics](#lyrics).
- **Visualizer**: Off, Bars, Glow or Glow + Bars (default Off). See [Lyrics](#lyrics).
- **Back to Now Playing**: Off, 1, 2.5, 5 or 10 minutes (default 2.5). After that long without a remote press or a voice command, Browse and any open menu close and the TV goes back to Now Playing, so a TV left on Browse still reaches the idle screen. Browse remembers its section; the search text is cleared.

![Idle screen](screenshots/tv-idle.jpg)

## Lyrion

![Lyrion](screenshots/tv-lyrion.jpg)

The same screen drives Lyrion players: Now Playing, the queue, Browse (Search, Home, Sources, Queue) and the volume.

## Voice

Any remote or speaker whose mic goes to Home Assistant Assist can drive the TV:

- **Search** opens Browse → Search on that TV with your words.
- **Play** finds the best matching album in your Roon library (exact title first, then a title containing the words, then the artist), or on TIDAL when nothing in the library matches, plays it on the zone the TV shows, and shows the search behind it. If you own two copies with the same title and artist (a CD and an SACD, say), the first match plays.

Home Assistant sends the words to Rabbit Hole:

```
POST /api/tv/voice
{"query": "wish you were here", "tv": "192.0.2.10", "action": "play"}
```

`tv` is the IPv4 address of the TV whose Rabbit Hole page should answer. `action` is `play` or `search` (anything else is a search). The reply is `200` with how many pages got it, `404` when no Rabbit Hole page is open on that TV, or `400` for empty words or a bad address.

An example for Home Assistant, with a phrase for each action (a plain "play ..." is left to Home Assistant's own media commands):

```yaml
rest_command:
  rabbit_hole_voice:
    url: "http://rabbit-hole.local:3777/api/tv/voice"
    method: POST
    content_type: "application/json"
    payload: '{"query": {{ query | tojson }}, "tv": "{{ tv }}", "action": "{{ action }}"}'

automation:
  - alias: Rabbit Hole voice
    triggers:
      - trigger: conversation
        command:
          - "search [for] {query}"
          - "play [the] album {query}"
    actions:
      - action: rest_command.rabbit_hole_voice
        data:
          query: "{{ trigger.slots.query }}"
          tv: "192.0.2.10"
          action: "{{ 'play' if (trigger.sentence | lower).startswith('play') else 'search' }}"
      - set_conversation_response: "OK"
```

Speech to text can drop the first word if you start talking the instant you press the mic, so pause for a second before "search" or "play".

## Remote

| Key | Does |
|-----|------|
| D-pad | Moves between controls. The cursor stays where you leave it |
| OK | Presses the focused control |
| Play/pause, next, previous, stop | Control the zone or player on screen |
| Fast forward, rewind | Skip 10 seconds forward or back. The seek bar itself cannot be selected with the D-pad |
| Back | Closes a menu, leaves a folder, returns from Browse to Now Playing, then leaves the app |
| Menu (Android app) | Changes the server address |

## Updates

When the server restarts with a new version of the TV page, every open TV page reloads itself and puts the cursor back where it was. The server fingerprints `tv.html` and every local file it loads. A server update that leaves those files alone does not reload the TV.

## HQPlayer pages

In the [Android TV app](../android-tv/README.md) (0.1.3 or later), when the zone plays through HQPlayer, the zone's name in the signal chain opens a menu of the pages the server knows: HQPweb, Rouen, HQPTuner and HQPlayer's web interface (`HQPWEB_URL`, `ROUEN_URL`, `HQPTUNER_URL`, `HQPLAYER_WEB_URL`). The page opens full screen. The arrows move a pointer, faster while held, and scroll at the top and bottom edges; **OK** presses; **Back** returns to Now Playing.

Rouen plays to the zone chosen in Rouen, which is not always the zone on Now Playing.

Changes made there are real changes. Volume is locked: the pointer does not press a volume or mute control, and the app drops requests that set the volume, mute or unmute, its limits, its startup level, gain or loudness, along with HQPweb's Undo and restart volume cap, a preset that saved a volume, and HQPTuner's Restore, speaker settings and loading of a whole preset. Load those from a computer.

HQPlayer's web interface asks for a login on some of its pages, such as Configuration. The app does not sign in, so those stay closed. HQPTuner may ask for HQPlayer's username and password the first time on each TV; leave Host empty. A TV browser does not show the menu.

## Artist art

With `THEAUDIODB_API_KEY` set on the server, Now Playing shows a photo of the artist fading in on the right, and the band's logo in place of the artist's name. It works for Roon and Lyrion. An artist without a logo keeps the plain name, and an artist without a photo leaves the page as it was.

Only an artist with exactly the same name is used. Two artists can still share a name, so **Settings > Artist Art** lets you pick another photo, choose **No Photo**, hide the art for an artist with **Wrong Artist: Hide It All**, or turn it off for every artist. Each TV keeps its own choices.

**Rotate Photos**, in the same menu, shows the artist's photos in turn: every 30 seconds, 1, 2 (the default) or 5 minutes, or not at all. It starts with the photo you picked; when you have not picked one, each return to an artist starts with the photo after the last one that TV showed. It also runs on the idle screen, and never brings back art you hid with **No Photo** or **Wrong Artist**.

When several artists share a track, the photo is of the first one and the names stay as text.

Photos and logos are made and uploaded by TheAudioDB's community.

## Lyrics

With **Settings > Lyrics** on, Now Playing shows the words beside the album art in place of the song details. The route to the device and Up Next stay on screen. Timed lyrics follow the song: the current line is large and lit, sung lines fade, and the list scrolls by itself. Lyrics without timing are marked **Not Timed** and scroll at the pace of the song. A song with none says **No Lyrics Found**, an instrumental says **Instrumental**, and the usual details stay.

Lyrics come from [LRCLIB](https://lrclib.net), a free lyrics site. Rabbit Hole sends it the artist, title, album and length of the song playing, nothing else, and only while Lyrics is on. When the exact album is not found, it searches for the same title by the first artist and takes only a recording within two seconds of the same length, so a live or extended version never gets the wrong words. Answers are kept on the server: found lyrics for 60 days, songs without any for 7. On Roon radio, a song is looked up once Rabbit Hole knows its artist, title and length. A station does not say how far into the song it is, so radio lyrics are marked Not Timed and scroll at an estimated pace, counted from when the song's name appeared on the TV. A stream that does not name its song, or whose length is unknown, is never looked up.

**Settings > Visualizer** adds bars under the album art, a glow around it in the art's own colour, or both. They move with the shape of the song taken from its waveform, the same one the seek bar draws, not a live sound analysis, so a song with no waveform shows neither. The bars show the rises and falls in the seconds around the playing spot, so a song mastered loud all the way through still moves; silence stays low.


## Weather

The weather by the clock comes from [Open-Meteo](https://open-meteo.com/) and needs `WEATHER_LATITUDE` and `WEATHER_LONGITUDE` in the server's `.env`. See [TV in the README](../README.md#tv) for all the settings.
