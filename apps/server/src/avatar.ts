import type { AvatarLook } from "@poker/protocol";

const BACKGROUNDS = ["#8a3b20", "#35566b", "#6b5634", "#6b3557", "#356b47", "#5c3434", "#3f4f7a", "#7a6a2f"];
const HATS = ["#2b1a10", "#1a1a1a", "#8a6a3e", "#6e4124", "#c9b27a", "#3a2012", "#e8e0cc"];
const SCARVES = ["#b3261e", "#e8e0cc", "#2a5bb3", "#d98a2b", "#1a1a1a", "#7a1f16", "#2f7d50"];
const SKINS = ["#e0b48c", "#e8c29c", "#d9a878", "#f0c8a4", "#c89468", "#a8764e"];

function hash(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A stable cowboy look derived from the player's id. */
export function avatarFor(playerId: string): AvatarLook {
  const h = hash(playerId);
  return {
    bg: BACKGROUNDS[h % BACKGROUNDS.length],
    hat: HATS[(h >>> 4) % HATS.length],
    scarf: SCARVES[(h >>> 8) % SCARVES.length],
    skin: SKINS[(h >>> 12) % SKINS.length],
  };
}
