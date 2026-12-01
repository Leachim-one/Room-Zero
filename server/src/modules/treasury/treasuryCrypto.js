import {
  encryptFieldText,
  decryptFieldText,
  encryptMinorUnits,
  decryptMinorUnits,
  majorToMinorUnits,
  minorToMajorUnits,
  isEncryptedValue,
  getFieldCryptoStatus,
} from '../security/fieldCrypto.js';

export {
  encryptMinorUnits,
  decryptMinorUnits,
  majorToMinorUnits,
  minorToMajorUnits,
  isEncryptedValue as isEncryptedField,
  getFieldCryptoStatus as getTreasuryEncryptionStatus,
};

export function encryptTreasuryText(plaintext) {
  return encryptFieldText(plaintext);
}

export function decryptTreasuryText(encoded) {
  return decryptFieldText(encoded);
}

// Stores exact integer minor units encrypted with AES-256-GCM; returns major-unit decimal cleanly.
export function encryptTreasuryNumber(majorNum) {
  return encryptMinorUnits(majorToMinorUnits(majorNum));
}

export function decryptTreasuryNumber(encoded) {
  return minorToMajorUnits(decryptMinorUnits(encoded));
}
