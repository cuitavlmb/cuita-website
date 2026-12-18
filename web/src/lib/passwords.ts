import crypto from "node:crypto";

// Cryptographically random password pieces (Math.random() is guessable).
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function randomSuffix(n = 8): string {
  return Array.from({ length: n }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join("");
}
