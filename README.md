# Online Western

# Project created by myself, gameplay choices are strictly mine, but technical realisation done almost exclusively with Claude Code to see how well it works as a tool.


A browser shooter with a first- or third-person view, set in a Wild West town, with online multiplayer.

- Characters: "Joe" (Cowboy) and "Erika" (Cowgirl) from Mixamo, with animations.
- Weapon: a revolver with firing and reloading animations.
- Hit system that depends on where the bullet lands.
- Town: a saloon, general store, sheriff's office and a church at the end of the street that you can walk into (low-poly models from CGTrader).
- Horses: buy one for $1000 and ride it, alone or with a friend sitting behind you.
- Almost all sounds are synthesized in the browser; the only audio files are the honor-loss and honor-gain sounds and the eagle's cry.

**Live version:** http://144.24.174.135 (port 80)

---

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` | move |
| mouse | look around |
| `Shift` | sprint (forward, sideways, diagonally; backwards too in 3rd person view) |
| `Space` | jump |
| `C` / left `Ctrl` | crouch |
| `Tab` | draw / holster the revolver |
| hold **right mouse button** | aim |
| **left mouse button** | shoot (the first click draws the gun); without aiming you can shoot twice as fast, but the gun kicks much harder |
| `R` | reload (6 rounds) |
| `V` | switch between 1st and 3rd person view (over the right shoulder, with or without the gun out) |
| `E` | get on or off a horse, sit behind another rider, pitch a tent or build a house you're carrying, go in or out of a house, use its desk, chest or bed, read the bulletin board, search a body, pick up a money pouch, the eagle or a dead animal, trade with the merchant, talk to the townsfolk, give money to another player |
| `Q` | satchel (inventory); `Q` or `Esc` closes the satchel, the merchant window and the pause menu |
| `1`–`9` | use the item on that slot of your bar (hat, poncho, bandage, field glasses, compass, tent, house) |
| `Enter` | chat: type a message and press `Enter`; only players within 15 m hear it (`Esc` cancels) |
| `H` | whistle: your horse comes running |
| `F` | tear down a tent you're standing next to (yours or anyone's) |
| `Esc` | pause (there you can change your name and character, or click **Die and start over** to die and start again); `Esc` again (or `Q`) returns to the game. `Esc` in the satchel or at the merchant closes the window and goes straight back to the game, without pausing. If the browser doesn't give the mouse back right away, "Click to look around" appears in the middle: one click restores looking around |

On the start screen you choose a character: **Cowboy** (Joe) or **Cowgirl** (Erika). Other players see the character you chose, and you can change it in the pause menu (`Esc`). Then you enter your name. A random western name is filled in (Tex, Butch, Rusty…, or for Cowgirl: Annie, Belle, Calamity…), which you can accept or change; 16 characters at most. The **Ride in** button unlocks only once all models have loaded.

---

Every player spawns (also after death) at a random spot in town: in the open, away from buildings and other players, facing the centre.

## Eagle

An eagle circles high above the town and can be shot down.
- When hit, it tumbles down and stays on the ground; everyone gets a message, e.g. "Tex shot down the eagle".
- All players see the eagle in the same place in the sky, and a downed eagle falls the same way for everyone and lands at the same spot.
- After 25–60 s a new eagle appears over the town (for everyone at the same moment).

## Money, satchel and leaderboard

Everything below is run by the game server (`town.js`), so it works only with `node server.js`, not with a plain file server.

- **Saved players:** on the first visit the browser makes a secret UUID and keeps it in `localStorage`. The server stores the player's name, character, money, kills, satchel, bar, worn hat and poncho, tent, horse and house (with its guests and chest) under it in `data/players.json` (every 5 s and when it stops), so they survive closing the browser and restarting the server; the join screen suggests the same name and character. Clearing the browser's site data, or another browser or computer, means a new player. The UUID is sent only to the server, never to other players. The same browser can play in one tab at a time: opening the game in another tab takes over from the first one.
- **Changing your name** (pause screen) renames your tent, horse and house too.
- **Money:** everyone starts with $0. Whoever dies leaves all their cash by the body; the killer (or anyone) takes it with `E`. When a player rejoins or leaves, the money stays on the ground as a pouch for 5 minutes.
- **Satchel (`Q`):** a 9×9 grid in RDR2 style, with your money at the top (money takes no space). Items of the same kind share one slot (e.g. several eagles). With a full satchel you can't pick up a new kind of item.
- **Hats:** everyone starts with a brown hat, already on. More from the merchant: brown ($10), white ($15), red ($20), black ($25), blue ($20), green ($20), purple ($30), pink ($30), rainbow ($75). Clicking one in the satchel (or pressing its `1`–`9` key) puts it on; again takes it off, leaving you bareheaded. Other players see the colour.
- **Horse ($1000):** bought from the merchant, it waits in the street in front of the store. One each: buying another sends the old one off. Anyone can ride any horse nobody is sitting on (the shop and the `E` prompt say whose it is). `E` next to it gets on, `E` in the saddle gets off (to the side); left alone it just stands where it was left. In the saddle: `W` gathers speed (up to about 11 m/s) and the speed is kept when you let go, `S` slows it to a stop, `S` again from standing walks it backwards for as long as it is held, `A`/`D` turn it (in first person the view turns with it; in third person the camera stays where you point it). You can draw and shoot from the saddle; the mouse still looks around. It won't walk into walls or up onto anything higher than a porch. It can be shot: three body shots or one to the head kill it, throwing the rider; the owner is told who did it, and the body is taken away after 30 s. Dying in the saddle frees the horse. When its owner leaves, the horse stays for 5 minutes (longer while someone is riding it), then it's gone until the owner returns and is back where it last stood. If it's shot while the owner is away, it's lost.
- **Whistling (`H`):** your own horse runs to you from wherever it stands, round buildings and houses, and stops a couple of metres away; indoors, it waits in front of the house. It can't come while someone is riding it, and it gives up if it can't get to you. Players within 80 m hear the whistle.
- **Riding together:** `E` next to a horse someone else is riding (while it stands or walks slowly) sits you behind them. The rider steers; you can look around, draw and shoot, and neither of you can hit the other. `E` gets you off; when the rider gets off, dies or leaves, or the horse is killed, you are off too. Two is the most a horse carries.
- **Bandage ($25):** while bleeding out, its `1`–`9` key (or a click in the satchel) puts one on every wound that can still take one, and those wounds bleed at half the speed. A second one halves it again, to a quarter of the original speed, which is the slowest it gets. A new wound bleeds at full speed until it is bandaged too, again up to twice, without changing the wounds already at the limit. Bandages only buy time: the clergy stops the bleeding. Outside of bleeding out, and when no wound can take more, none is used up.
- **Black poncho ($50):** the same poncho dyed black. One poncho is worn at a time: putting one on takes the other off.
- **Poncho ($25):** worn the same way as a hat (click or its `1`–`9` key; again takes it off), and together with any hat. It hangs from the shoulders and moves with the upper body; other players see it.
- **Bar (`1`–`9`):** the top row of the satchel. Hats, the poncho, bandages, field glasses, compass, tent and house can go there, only by your choice: drag an item onto a slot, or point at it and press a number key (new items always go into the satchel, never onto the bar by themselves). Dragging an item back into the satchel takes it off the bar. While playing, the number keys use the items on it; the bar itself is not shown on screen, only in the satchel.
- **Dropping items:** right-click an item in the satchel drops one, `Shift`+right-click drops the whole stack, and dragging it out of the satchel window drops the stack too. It lands in front of you in the same bag a body's money turns into, and anyone can pick it up with `E` within 5 minutes. Nothing is dropped when you die (only money).
- **Dropping money:** type an amount next to your money at the top of the satchel and press **Drop** (or Enter). It lands in front of you in a pouch anyone can pick up with `E` within 5 minutes.
- **Field glasses ($100):** their key takes them out (the gun goes away). Hold the right mouse button to look through them, and scroll to zoom further in or out. Left click or `Tab` puts them away and draws the gun.
- **Compass ($75):** its key shows or hides a compass strip at the top of the screen with N, E, S, W and the points between them (north is the -z direction of the map).
- **Tent ($200):** its key (or a click in the satchel) makes you carry it: the gun and field glasses go away, and a see-through tent shows where it will stand, 3 m in front of you with the door towards you (red where it can't go: in or against a building, or within 4 m of someone else's tent). `E` pitches it there; the key again, `Tab` or a click puts it away. A pitched tent is used up. After dying (or Die and start over) you wake up at its door until it is torn down. Anyone can tear it down with `F`. One tent per player: pitching a new one takes your old one down (the `E` prompt warns you). When its owner leaves the game, the tent stays for 5 minutes, then it's put away and stands in the same place again when they return.
- **House ($6000):** bought like any item, then placed like the tent: its key shows a see-through house in front of you with the door towards you (red, with the reason, where it can't go), and `E` builds it. It needs open ground that isn't too steep, off the main street and clear of buildings, tents, horses and other players' houses. One house per player: a new one replaces the old one and keeps its guests.
  - `E` at the door goes in or out. Only the owner and the guests they allow can enter. Inside are a big bed, a desk and the door; bandits can't see anyone indoors, and the walls stop bullets.
  - `E` at the desk opens the **house options**. The owner can let in players who are in town, let a guest wake up there, remove guests, and tear the house down (asks twice, no refund). A guest who may wake up there chooses it at the same desk.
  - `E` at the **chest** next to the bed (for the owner, and the guests who may wake up there) stores items and money: click an item to move one across, `Shift`+click to move all of that kind, or type an amount and press **Put in** or **Take out**. What's inside is not lost when you die. It moves along when you build a new house, and comes back to the owner when they tear the house down.
  - `E` at the **bed** lies down, for anyone inside; there is room for two. `E`, moving, jumping or drawing the gun gets you up. You can also jump onto the bed, the chest and the desk.
  - **Where you wake up** (after dying and when you ride in): your own tent first; with no tent, the house you chose as a guest, or else your own house; otherwise a random spot around town.
  - A house stays standing while its owner is away and after the server restarts.
- **Bulletin board:** stands between the saloon and the sheriff's. `E` in front of it opens it: read the notes, pin up your own (140 characters, as many as you like) or take yours down. It holds 12; when it is full the oldest falls off. The latest eight can be read on the board itself. Notes stay after their author leaves and after the server restarts.
- **Chat:** `Enter`, heard by players within 15 m (at most one message every half second, 120 characters).
- **Eagle:** a downed eagle is picked up with `E` (one player only) and sold to the merchant for $25. Whoever shoots one down hears the honor-loss sound.
- **Giving money:** `E` next to another living player (within about 2.5 m) opens the "Give money" window: quick amounts $1, $5, $10, $50, "All", or your own amount, then **Give** (or Enter). Both players get a message. The window closes by itself when the other player walks away or dies.
- **"MOST WANTED" leaderboard** on the left: most kills (players and NPCs), then most money. It lists the players in town right now.

## NPCs

NPC bodies use the same hit rules as players (head, heart, thigh, arm…).

- **Walls:** NPCs go round buildings, houses and the bulletin board and can't walk into them; only the clergy is ever inside the church. A bandit who can't get at someone for 30 s gives up.
- **7 townsfolk:** walk around town, have names from `assets/man-names.txt` / `assets/women-names.txt` and one of the two characters, carry no weapons. Each carries $0–35. They flee when someone shoots nearby or when they get hit. `E` next to one who isn't running makes them stop, face you and say something, which everyone within 15 m reads in the chat. What they say is picked from `assets/npc_texts.txt`, one line per saying (up to 200 characters); changes to the file work right away, without restarting the server. Killing a townsperson, the merchant or the clergyperson plays the honor-loss sound, killing any bandit the honor-gain sound; after 10–15 s a new one appears in town.
- **Merchant:** walks to the General Store and stands on the porch; "Merchant" and a name above the head, wears a blue hat. Buys eagles, deer, mountain lions and wolves; sells hats, the poncho and black poncho, bandages, field glasses, the compass, tents, horses and houses. After death (carries nothing) a new one arrives after 10–15 s.
- **Clergyman / clergywoman:** stands at the pulpit inside the church, in a black hat and black poncho. Bleeding out? Press `E` next to them: they name a price ($75 for a leg, $200 for the heart), and `E` again pays and stops the bleeding. A shot thigh still limps for 30 s afterwards (no sprinting, jumping or crouching). If killed, a new one is back at the pulpit in 10–15 s.
- **Bandits:** three, roaming outside town; a bounty ($10–100) and a name above the head, black hat. 9 in 10 are men. Now and then they raid someone in town (a player or a townsperson); a player outside town is attacked much more often. They aim quite well: up close they hit about 80% of the time, from afar less often (40% at least). For killing a bandit the bounty goes straight to your money, and $2–50 more is left by the body to take. A killed bandit never comes back: after 10–20 s a brand-new one appears (new name, character and bounty), and the server never reuses the names of killed bandits.
- **Extreme bandits (the gang):** while no player is within 50 m of any of them, grey smoke rises from their camp, so you can find them from afar. Six, far from town (150–280 m from the centre). Bounty from $1 to $500, $2–50 by the body. They stick together: when walking they usually head towards the rest of the gang, and a new one usually appears next to the others. They don't raid the town, but they shoot at a player who comes within about 45 m. Whoever shoots one (even killing it with one shot) has the rest of the gang nearby (about 60 m) on their back. They don't chase a player back towards town. They don't respawn one by one, only as a whole gang: when the gang is beaten, six brand-new ones appear 30–60 s later at a new camp (at least 120 m from players). The gang is beaten when all are dead, or 1–2 are left and either they ran more than 60 m from where the last one fell, or only two have been left for a minute; those survivors join the new gang, so there are always six.
- **Bandit movement:** they run only for a reason: a straight path to someone more than 30 m away, or a fresh wound (last 6 s). Otherwise they walk (during a chase with the gun drawn). After a sharp turn they walk for a moment, and they go around a building on one chosen side. They shoot standing still within 18 m and move on only when the target goes more than 24 m away. After a raid they walk away calmly, unless they've been shot.
- **Aiming at a bandit:** hold your aim on any bandit within 15 m for about half a second, with nothing in between, and he turns on you if he sees you: he has to be facing your way (you can be up to 80° off to his side), so aiming at his back is safe (one of the gang brings the others along). A bandit already fighting a player sticks with them.
- **Shooting towards a bandit:** when a player fires within about 30 m of a bandit (regular or gang), aiming his way (within about 25° or 3 m of the line of fire), the bandit starts shooting at that player, even if the shot missed.

## Wild animals

The server moves them; they walk round houses and buildings. A shot to the head kills any of them; two body shots kill a deer or a wolf, three a mountain lion. A dead one lies there for 90 s: `E` puts it in your satchel, and the merchant buys it. They don't count as kills on the leaderboard.

- **Deer:** eight, north-east of town, usually together, grazing and slowly moving about. $75 each. When one dies, another turns up 10–20 s later somewhere else in their country and walks over to the rest. Shooting one plays the honor-loss sound. They don't run from gunfire.
- **Mountain lion:** one, in the east. It walks slowly towards the deer and prowls round them (without hurting them). Within 40 m of a player it runs at them (17 m/s; a sprinting player does 6.5, a galloping horse 11) and from 5 m it jumps, which kills at once. $125. A new one comes 30 s after it dies. Shooting it plays the honor-loss sound.
- **Wolves:** three, anywhere on the map at least 50 m from the edge of town. Within 20 m of a player a wolf runs at them and bites a leg once: half the bites are to the thigh (bleeding out, limping), half to the shin (no running for 10–20 s). Then it makes off and leaves that player alone for 20 s. $50. A new one comes 30 s after one dies.
- Nobody is attacked inside a house. An animal that can't get at someone for 12 s (in the church, say), or is left well behind, gives up.

## Combat rules

Aimed shots (right mouse button held) come at most every 0.35 s. From the hip it is every 0.175 s, but each shot throws the view up about three times as far and a little to the side.

The game turns the hit point into a body part by picking the skeleton bone closest to the hit.

| Hit | Effect |
|---|---|
| **Head** (also neck) | instant death |
| **Heart** (whole chest) | bleeding out, death after a random 1–15 s; "HEART" under the crosshair |
| **Belly** (torso below the ribs) | no sprint or jump for 5 s, light bleeding; "BODY" |
| **Right arm** (gun arm) | no shooting or aiming for 5–10 s, light bleeding; "RIGHT ARM" sideways along the right edge |
| **Left arm** | only light bleeding for 5–10 s; "LEFT ARM" sideways along the left edge |
| **Thigh** | bleeding out, death after 15–60 s; until death no crouch, sprint or jump; "LEG" in the bottom corner on the side of the hit leg |
| **Below the knee** | no crouch, sprint or jump for 10–20 s, light bleeding; "LEG" |

**Bleeding out**
- The screen turns red from the edges.
- Several wounds add up their blood loss, so death comes sooner.
- Every hit leaves one big drop of blood on the ground beside whoever was hit (player, NPC, horse or wild animal).
- Whoever bleeds out, player or NPC, leaves drops of blood behind; they dry up after a minute. A bandage on every wound stops the trail.
- Bandages slow it down: each wound takes two, to a half and then a quarter of its speed.
- The timer keeps running when the browser tab is in the background.

**Light bleeding**
- Pulsing blood splatters on the screen.
- Unrelated to bleeding out.

**Labels and hits**
- The crosshair shows only with the gun out (in 3rd person only while aiming).
- Labels disappear after 3 s.
- A hit jerks the view; there is no red flash, because red means only bleeding out.

**Death**
- A black screen with a white "death" and a **Rejoin** button, which respawns the player at full health at a random spot in town.

**Other players**
- A killed player's body falls over and lies in the street.
- Bullets pass through dead bodies, hats and ponchos (a horse takes the bullets that hit it, its rider's body the rest).
- Everyone gets a message, e.g. "You shot Tex dead".

---

## Multiplayer

- Every player connects to the server over WebSocket at `/ws`. The server relays each player's messages to all the others.
- Player state is sent 20 times a second: position, direction, animation, aiming, weapon, name, death.
- Separate events are: shot (with the body part hit), reload, death and leaving the game.
- When the connection drops, the game shows "reconnecting…" and retries every 2 s.
- A page served without the game server, e.g. by `python -m http.server`, falls back to `BroadcastChannel`. Then only tabs of the same browser on one computer see each other.
- In 1st person view, others see the character facing where the camera looks:
  - when walking backwards the walk animation plays in reverse;
  - when strafing the legs turn up to about 70°, and the torso turns towards the camera;
  - the head tilts up and down with the camera.
- In 3rd person view the character turns in the direction of movement, and faces the camera while aiming.

---

## Project structure

```
index.html          the whole game (Three.js 0.160 from the unpkg CDN): world, characters, animations,
                    weapon, sounds, combat, networking
server.js           Node server: serves index.html, assets.bin and the name lists, relays player messages (/ws)
town.js             the server-run town: NPCs, money, satchels, loot, horses, houses, chests, bulletin board, eagle, wild animals, leaderboard
assets/man-names.txt    men's names (suggestions for players and NPC names)
assets/women-names.txt  women's names
assets/npc_texts.txt    what the townsfolk say, one line each
sources.txt         where every model, animation, sound and library comes from
build-assets.js     packs the models and the sounds from assets/ into assets.bin
tools/convert-models.py  turns the downloaded CGTrader models into small game-ready GLBs (Blender)
tools/convert-house.py   the same for the house players can buy
tools/convert-animals.py the same for the deer, the mountain lion and the wolf
assets.bin          packed models (generated, ~80 MB)
package.json        dependency: ws
npcs.txt            NPC specification
combat_system.txt   combat system specification
inventory.txt       satchel and shop specification
todo.txt, ideas.txt task list and ideas
```

Not in the repository (kept only locally, see `.gitignore`):

```
assets/models/      source models (licence forbids sharing them as files)
  joe.fbx             Joe from Mixamo (with textures, ~53 MB)
  erika.fbx           Erika from Mixamo (Cowgirl); Joe's animations are retargeted to her in code,
                      and her quiver of arrows is cut out on load
  anims/*.fbx         Mixamo animations (12 are used, see below)
  revolver/           CC0 revolver (loafbrr, OpenGameArt): GLTF with embedded textures
  buildings/          CGTrader building set (OBJ + TGA, as downloaded)
  church/             CGTrader church (zip as downloaded, unpacked into church/files/)
  horse_model/        CGTrader horse (as downloaded) and horse_game.glb (made by tools/convert-models.py)
  deer_model/, lion_model/, wolf_model/  CGTrader animals (as downloaded)
  animals/            deer, lion and wolf GLBs (made by tools/convert-animals.py; their skeletons are built in code)
  poncho/             CGTrader poncho (as downloaded) and poncho_game.glb (made by tools/convert-models.py)
  town/               saloon, store, sheriff and church GLBs (made by tools/convert-models.py)
  western_house/      CGTrader house (as downloaded) and house_game.glb (made by tools/convert-house.py)
assets/sounds/low.mp3  honor-loss sound (packed into assets.bin)
assets/sounds/high.mp3 honor-gain sound (packed into assets.bin)
data/players.json   saved players, written by the server (not in the repository: it holds their UUIDs)
assets/sounds/eagle.mp3  the eagle's cry (packed into assets.bin)
backups/            .rar backups
node_modules/       installed by npm install
```

Animations used: `breathing_idle`, `walking`, `standard_run`, `jump`, `crouch_idle`, `crouch_walk_forward`, `pistol_idle`, `pistol_walk`, `pistol_walk_backward`, `pistol_strafe` (left), `pistol_strafe_2` (right), `pistol_run`.

### Model bundle (`assets.bin`)

The server serves no model files, only a single bundle:
- the files are joined, with a small JSON index at the start;
- the whole thing is gzip-compressed and scrambled with an xorshift32 stream seeded by `BUNDLE_SEED`, stored in `index.html`;
- the bundle is served only to the game's `fetch()` requests; opened directly in a browser tab it returns 404.

This protects against simply downloading the files, not against a determined reverse engineer. Typical Unity or Unreal games are protected at about the same level.

**After any change to the models or the animation list** (needs the local `assets/models/` and `assets/sounds/` folders):

```powershell
node build-assets.js
```

The buildings, the church and the poncho are first converted from the downloaded files with Blender 3.6 (metres, front facing +z, fewer triangles, 1024 px textures):

```powershell
& "C:\Program Files\Blender Foundation\Blender 3.6\blender.exe" -b -P tools/convert-models.py
```

Their collision boxes are in `TOWN_BUILDINGS` in `index.html` and, turned into world boxes, in `BOXES` in `town.js`: change both together.

---

## Running locally

```powershell
npm install
```

```powershell
node server.js
```

The game then runs at http://localhost:8124 (set another port with the `PORT` variable). To test multiplayer, use different browsers or a private window: tabs of one browser share a UUID, so they are the same player. `SAVE_FILE` sets another place for the saved players.

The game also runs with `python -m http.server 8123`, but then multiplayer covers only tabs of the same browser.

---

## Server (VPS)

- **Machine:** Oracle Cloud, Ubuntu 22.04, `ubuntu@144.24.174.135`, reached over SSH with a key.
- **Game folder:** `/home/ubuntu/online-western`, a clone of this repository (plus `node_modules/ws`).
- **Node.js:** v12 from the Ubuntu repository, so the server code must avoid `?.` and `??`.
- **systemd service:** `online-western.service`
  - runs as the `server` user, made only for this: no login, no home, no sudo; its one privilege is using port 80 (`CAP_NET_BIND_SERVICE`);
  - sees the game folder read-only (as `/opt/online-western`) and nothing else in `/home`; the only place on disk it can keep anything is `/var/lib/online-western`;
  - starts at boot and restarts after a crash;
  - the port is set by `Environment=PORT=80`, the save file by `Environment=SAVE_FILE=...`.
- **Saved players:** `/var/lib/online-western/players.json` (only `server` and root can read it). To copy it: `sudo cp /var/lib/online-western/players.json ~/backups/`
- **Old test server:** `testserver.service` (Python, page from `/root/test`) is **stopped and disabled**, but nothing was deleted. Restoring it first requires moving the game off port 80:
  ```
  sudo systemctl enable --now testserver.service
  ```

### Deploying changes

1. After changing the models, run `node build-assets.js` first.
2. Commit and push to GitHub.
3. On the server:
   ```
   cd ~/online-western && git pull && sudo systemctl restart online-western
   ```
   A change to `index.html` or `assets.bin` alone works without the restart. If `package.json` changed, run `npm install` before restarting.
4. Players with the game open must refresh the page. Browsers download `assets.bin` again only when the file has changed.

Useful commands on the server:

```
systemctl status online-western
journalctl -u online-western -n 50
```

---

## Backups

Local `.rar` backups of the whole project go into `backups/` (not in the repository):

```powershell
& "C:\Program Files\WinRAR\Rar.exe" a -r -m3 "-xbackups" "-xbackups\*" backups\backup_YYYY-MM-DD_HH-MM.rar *
```

Backups of the server folder are in `~/backups/` on the VPS.

---

## Licences and sources

- **Characters and animations:** Mixamo (Adobe). They may be used in games, but the model and animation files themselves may not be shared, which is why only the scrambled `assets.bin` is published and served.
- **Revolver:** CC0 (public domain), by loafbrr, OpenGameArt.
- **Honor-loss and honor-gain sounds** (`assets/sounds/low.mp3`, `high.mp3`): third-party sounds, not licensed by this project.
- **Eagle cry** (`assets/sounds/eagle.mp3`): supplied by the creator; see `sources.txt`.
- **Buildings, church, poncho and horse:** free CGTrader models under the "Royalty Free License (no AI)" (authors and links in `sources.txt`); like the Mixamo files, they ship only inside `assets.bin`.
- **Deer, mountain lion and wolf:** free CGTrader models, also only inside `assets.bin`; their licences are still to be checked (links in `sources.txt`).
- **The rest of the world** is built in code, and the other sounds are synthesized with Web Audio: signs, the bulletin board, the inside of the house, terrain, cacti, barrels, tumbleweeds, the eagle, the sky.
- **Libraries:** Three.js 0.160 (MIT, from the unpkg CDN) and `ws` (MIT).
