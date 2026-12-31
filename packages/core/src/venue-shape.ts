// Browser-safe venue and event constants, shared by the event form and the server.

/** A seated hall: blocks side by side (left to right), the same number of rows in each. */
export type VenueLayout = { sections: { name: string; seats: number }[]; rows: number };

export const COVERS = ["mic", "music", "trophy", "smile", "food", "book"] as const;
/** Price block colours in order, front block first (violet and gold as on the design). */
export const TIER_COLORS = ["#7c3aed", "#4b3e64", "#db2777", "#0e7490"] as const;
export const rowLetter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`);

/** Sold pattern of the main-hall map on nexlsolutions.com/work/seatsense, rows A-J, blocks split by spaces (x sold, V VIP, g Gold). Used by the demo seed and the landing page. */
export const DEMO_HALL_PATTERN = [
  "xVVxV xVVxxVxVVx VxVxx",
  "xxVxV xVVxVxxVVx VxVVx",
  "VVxVV VxVVVVxVVV xVVVV",
  "gggxg ggxggggxgg gxggg",
  "ggggx gggxggggxg ggxgg",
  "xgggg ggggxggggx gggxg",
  "gxggg xggggxgggg ggggx",
  "ggxgg gxggggxggg xgggg",
  "gggxg ggxggggxgg gxggg",
  "ggggx gggxggggxg ggxgg",
];
