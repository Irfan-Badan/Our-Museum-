// ✏️  EDIT THIS FILE to make the museum yours.
// Photos go in /public/photos (jpg / png / webp). Your song goes in /public/music.

export const config = {
  title: 'Our Museum',
  herName: 'Kaviya',
  myName: 'Irfan',

  // After deploying, put the live link here so /qr makes the right code.
  // Leave empty to use whatever address the /qr page is opened on.
  siteUrl: '',

  // An mp3 at public/music/our-song.mp3 plays softly in the background ('' = no music).
  song: '/music/our-song.mp3',

  // The two characters. Any VRoid Studio export (.vrm) or Mixamo-style .glb works.
  // Make yours in VRoid Studio, export as VRM, save it as public/models/him.vrm:
  // the museum uses it automatically (until then a stand-in model is used).
  her: {
    model: '/models/her.vrm',
    height: 1.6,
    outfit: { top: '#b0503a', bottom: '#33343c', shoes: '#3a2a22' }, // tints; remove a line to keep the original colour
  },
  showHim: false, // true = your character walks with her and sits beside her
  him: {
    model: '/models/him.vrm',
    fallback: '/models/him.glb',
    height: 1.77,
    outfit: { top: '#3a3a40', bottom: '#2a2c33', shoes: '#2b211b', hideHat: true },
  },

  // The TV on the dark wall. When you sit on the bench together it asks the question;
  // "Yes" brings a shower of hearts and then plays your video on the TV.
  tv: {
    question: 'Do you love me?',
    yes: 'Yes',
    no: 'No',
    noTaunts: ['Are you sure?', 'Think again', 'Wrong button', 'Nice try'],
    afterYes: 'I knew it. I love you more.',
    // played one after another on the TV (mp4 files in public/video)
    videos: ['/video/our-video-1.mp4', '/video/our-video-2.mp4', '/video/our-video-3.mp4'],
    endCard: 'I love you, Kaviya',
  },

  // The letter in the glass case at the centre. It unlocks once she has seen every photo.
  letterTitle: 'To Kaviya',
  letter: [
    'If you are reading this, you have just walked through every room of a museum built for one visitor only: you.',
    'Every frame on these walls holds a piece of us. The laughs, the journeys, the quiet ordinary days that somehow became my favourite memories.',
    'Thank you for being my calm, my chaos, my best friend, and my home.',
    'This collection will never be finished. I plan to keep adding to it for the rest of my life.',
  ],
  letterSign: 'Forever yours, Irfan',
};

export type Piece = {
  title: string;
  date?: string;
  caption: string;
  photo: string; // path inside /public, e.g. '/photos/first-date.jpg'
};

// The collection. The FIRST TWO hang large on the dark feature wall above the bench.
// Up to 20 pieces fit on the walls; add, remove or reorder freely.
export const collection: Piece[] = [
  { title: 'Where It All Began', caption: 'The start of my favourite story.', photo: '/photos/us-01.jpg' },
  { title: 'Us, Always', caption: 'My favourite place in the world is right next to you.', photo: '/photos/us-02.jpg' },
  { title: 'Your Smile', caption: 'The thing I look for first, every single time.', photo: '/photos/us-03.jpg' },
  { title: 'Just Us', caption: 'Nothing else matters when it is the two of us.', photo: '/photos/us-04.jpg' },
  { title: 'Little Moments', caption: 'The small days turned out to be the big ones.', photo: '/photos/us-05.jpg' },
  { title: 'My Favourite View', caption: 'Anywhere, as long as you are in it.', photo: '/photos/us-06.jpg' },
  { title: 'Together', caption: 'Two people, one heartbeat.', photo: '/photos/us-07.jpg' },
  { title: 'Silly Us', caption: 'Proof that we are the two most ridiculous people alive.', photo: '/photos/us-08.jpg' },
  { title: 'Home', caption: 'Not a place. You.', photo: '/photos/us-09.jpg' },
  { title: 'Golden Hours', caption: 'Time moves differently when I am with you.', photo: '/photos/us-10.jpg' },
  { title: 'Forever Kind of Love', caption: 'I would choose you again, in every lifetime.', photo: '/photos/us-11.jpg' },
  { title: 'Ours', caption: 'Every memory here belongs to us.', photo: '/photos/us-12.jpg' },
  { title: 'What Comes Next', caption: 'This wall is waiting for all the memories we have not made yet.', photo: '/photos/us-13.jpg' },
];
