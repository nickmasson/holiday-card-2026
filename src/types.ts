export type Media = {
  id: string; // served encrypted: /p/<id>.enc (full), /p/<id>.t.enc (thumbnail), /p/<id>.v.enc (video)
  kind: 'photo' | 'video'; // for a video, the .enc/.t.enc files are its poster frame
  w: number;
  h: number;
  blur: string; // tiny data: URI shown while the real image loads
  caption?: string; // overlaid on the photo: a few words in the corner, full text on hover/tap
  group?: string; // id of a "moment" in Section.groups; consecutive photos sharing it are shown together
  hero?: boolean; // use as the wide feature photo of its section ('feature' layout)
  loop?: boolean; // video only: plays silently on repeat inline (gif-style) instead of tap-to-play
  duration?: number; // seconds, videos only
  bytes?: number; // size of the encrypted video file, videos only
};

export type Layout = 'feature' | 'mosaic' | 'tight' | 'strip' | 'closing';

export type Section = {
  id: string;
  title: string;
  nav: string; // short label for the nav bar; falls back to title
  kicker: string; // small line above the title, e.g. dates
  story: string;
  quote: string;
  layout: Layout;
  items: Media[];
  groups?: Record<string, {title?: string; caption?: string}>; // titles/captions for "moments"
};

export type Chapter = {
  id: string;
  title: string;
  story: string;
  sections: Section[]; // a chapter with several sections gets its own heading
};

export type GreetingCard = {
  title: string; // front of the card, e.g. "Happy Holidays"
  message: string; // back of the card
  signoff?: string; // line before the name, default "With love,"
  family: string;
  members: string;
  photo?: Media; // optional photo on the back of the card
};

export type CardData = {
  year: string;
  title: string;
  subtitle: string;
  chapters: Chapter[];
  card?: GreetingCard; // older manifests lack this; the app falls back to `closing`
  closing: {message: string; signoff?: string; family: string; members: string};
};
