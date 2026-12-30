# Skin Shift

A free PS1-style horror game for browser and VR. You work the night shift at a fast food place, a gas station or a clothing store. Some of the customers are not human. Check their eyes, fingers, body, arms and legs, serve the real ones, and purge the rest.

- **Regular:** play alone or with friends (up to 8 in a room).
- **Not yourself:** one friend is a customer who is there to kill you.
- **VR:** open the site in your headset's browser and choose Enter VR.

## Website

`index.html` is the front page and `play/` is the game. There is no build step. To put it online, open the repository's **Settings, Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.

## Run it yourself

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`. VR needs `https` or `localhost`.

## How it fits together

| File | What it does |
| --- | --- |
| `play/js/psx.js` | Renderer: vertex snapping, texture warp, dithering |
| `play/js/textures.js`, `models.js`, `worlds.js` | Every texture, person, hat, item and room, made in code |
| `play/js/sim.js` | The rules of a shift. Only the room's host runs this |
| `play/js/net.js`, `voice.js` | Rooms and proximity voice over WebRTC |
| `play/js/vr.js` | Headset, controllers and floating menus |
| `play/js/main.js`, `ui.js` | Input, camera, HUD and menus |

Rooms use the free public [PeerJS](https://peerjs.com) server to introduce players, who then connect directly to each other. That means players in a room can learn each other's IP address, so share invite links only with people you trust. Rooms stay off the public list unless a player turns it on.

Uses [Three.js](https://threejs.org) and [PeerJS](https://peerjs.com), both under the MIT licence (see `play/js/LICENSES.txt`).
