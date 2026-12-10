// The genres a producer can pick for a beat, grouped for the picker. Shared by the browser and the server
// (the server only accepts these). Ghanaian and African styles come first. To add one, add it to a group;
// names must stay unique and under 40 characters.

export const GENRE_GROUPS: { label: string; genres: string[] }[] = [
  {
    label: "Ghana & West Africa",
    genres: [
      "Afrobeats", "Afro-fusion", "Afropop", "Afro Soul", "Afro R&B", "Afro Swing", "Alté",
      "Highlife", "Burger Highlife", "Palm-wine", "Hiplife", "Azonto", "Asakaa Drill", "Ghana Rap", "Street-hop",
      "Afro Dancehall", "Afrobeat (Fela-style)", "Fuji", "Jùjú", "Apala", "Mbalax", "Coupé-Décalé", "Zouglou",
      "Makossa", "Bikutsi",
    ],
  },
  {
    label: "Southern, East & Central Africa",
    genres: [
      "Amapiano", "Private School Piano", "Gqom", "Afro House", "Afro Tech", "Kwaito", "Bacardi", "Maskandi",
      "Bongo Flava", "Singeli", "Gengetone", "Benga", "Taarab", "Kizomba", "Kuduro", "Semba", "Afro-Zouk",
      "Soukous", "Ndombolo", "Congolese Rumba", "Sungura", "Zim Dancehall",
    ],
  },
  {
    label: "Traditional & North Africa",
    genres: [
      "Ghanaian Traditional", "Adowa", "Kete", "Agbadza", "Borborbor", "Kpanlogo", "Griot & Kora",
      "Desert Blues", "Ethio-Jazz", "Gnawa", "Raï", "Chaabi", "Arabic Pop",
    ],
  },
  {
    label: "Gospel & spiritual",
    genres: [
      "Gospel", "Afro Gospel", "Highlife Gospel", "Contemporary Gospel", "Urban Gospel", "Praise", "Worship",
      "Gospel Reggae", "Christian Hip-hop", "Choral", "Hymns", "Nasheed",
    ],
  },
  {
    label: "Hip-hop & rap",
    genres: [
      "Hip-hop", "Boom Bap", "Trap", "Drill", "UK Drill", "Grime", "Lo-fi Hip-hop", "Phonk", "Rage", "Plugg",
      "Jersey Club", "Old School Hip-hop", "Conscious Rap", "Cloud Rap",
    ],
  },
  {
    label: "R&B, soul & pop",
    genres: [
      "R&B", "Alternative R&B", "Neo-soul", "Soul", "Funk", "Disco", "Pop", "Dance-pop", "Indie Pop",
      "Synth-pop", "K-pop", "Singer-songwriter",
    ],
  },
  {
    label: "Reggae & Caribbean",
    genres: ["Reggae", "Dancehall", "Ragga", "Dub", "Lovers Rock", "Soca", "Calypso", "Zouk", "Kompa"],
  },
  {
    label: "Electronic & dance",
    genres: [
      "House", "Deep House", "Tech House", "Afro Deep", "Techno", "EDM", "Electro", "Trance",
      "Drum & Bass", "Dubstep", "UK Garage", "Breakbeat", "Ambient", "Downtempo", "Chillout", "Synthwave",
    ],
  },
  {
    label: "Latin & world",
    genres: [
      "Reggaeton", "Latin Pop", "Latin Trap", "Dembow", "Bachata", "Salsa", "Cumbia", "Baile Funk",
      "Bossa Nova", "Bollywood", "Bhangra", "World Fusion",
    ],
  },
  {
    label: "Jazz, rock & more",
    genres: [
      "Jazz", "Afro-Jazz", "Smooth Jazz", "Blues", "Rock", "Afro Rock", "Alternative Rock", "Punk", "Metal",
      "Country", "Folk", "Acoustic", "Classical", "Orchestral", "Cinematic", "Film Score", "Video Game",
      "Experimental", "Spoken Word", "Children's", "Other",
    ],
  },
];

export const GENRES: string[] = GENRE_GROUPS.flatMap((g) => g.genres);
const known = new Set(GENRES.map((g) => g.toLowerCase()));
export const isKnownGenre = (g: string) => known.has(g.trim().toLowerCase());
/** The list's spelling for a genre typed in any case, or null. */
export const canonicalGenre = (g: string) => GENRES.find((x) => x.toLowerCase() === g.trim().toLowerCase()) ?? null;
