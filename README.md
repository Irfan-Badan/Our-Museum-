# Our Museum · for Kaviya

A private 3D art museum. Kaviya walks through a gallery as her own 3D character while you walk
beside her. Every frame on the walls is one of your photos with a museum label. You can sit
together on the bench in front of the dark feature wall. Once she has seen every piece, the
sealed letter in the glass case at the centre opens.

## Run it
```bash
npm install
npm run dev        # http://localhost:3000
```

## Make it yours: everything is in `lib/config.ts`
1. **Photos**: put your pictures in `public/photos/` (jpg/png/webp), then list them in
   `collection` with a title, date and caption. The first two hang large on the dark
   feature wall. Up to 20 fit on the walls. Photos are cropped to fit the frames automatically.
2. **Letter**: `letterTitle`, `letter` (paragraphs) and `letterSign`.
3. **Song**: save an mp3 as `public/music/our-song.mp3` (set `song: ''` for silence).
4. **Your video**: save it as `public/video/our-video.mp4` (H.264 mp4, ideally under 50 MB).
   When she sits on the bench, the TV asks *Do you love me?*. Answering **Yes** brings a
   shower of hearts and then plays the video on the TV. Texts are in `tv`.
5. **Characters** (`her` / `him`): any VRoid Studio export works.
   - Install VRoid Studio (free, vroid.com/en/studio), choose a base model, style the hair,
     face and outfit, then use Camera/Export, Export as VRM.
   - Save yours as `public/models/him.vrm` (and, if you make her too, `her.vrm`).
   - Keep the file under about 15 MB (in the export dialog, reduce texture size to 1024).
   - `outfit` tints the top, trousers and shoes; delete a line to keep the original colour.
6. **Title**: `title` (shown on the loading screen and in the corner).

Her current model is pixiv's official VRoid sample (free to use and modify, credit not required).
5. **Title**: `title` (shown on the loading screen and in the corner).

## Put it online (free): Vercel
1. Push this folder to a GitHub repo (private is fine).
2. On vercel.com choose "Add New Project", import the repo, then Deploy.
3. Put the live link in `siteUrl`, or just open `/qr` on the live site.

## Print the QR card
Open `https://YOUR-LINK/qr`, check the link, then press **Print the card**.

## Controls
- Phone: joystick (bottom left) to walk; drag anywhere to look around; tap a frame to view it.
- Computer: W A S D / arrow keys; drag the mouse to look; E to interact.
- Progress is saved on her phone. To reset it, clear the site data in the browser.
