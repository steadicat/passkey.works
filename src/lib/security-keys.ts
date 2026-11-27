import type { ImageMetadata } from 'astro';
import yubikeyNano from '../assets/security-keys/yubikey-5c-nano.webp';
import googleTitan from '../assets/security-keys/google-titan-usb-c.webp';
import token2Card from '../assets/security-keys/token2-pin-plus-nfc-card.webp';

type ProductLink = { label: string; url: string };

interface SecurityKey {
  name: string;
  format: string;
  photo: ImageMetadata;
  alt: string;
  description: string;
  shop: ProductLink;
  specs?: ProductLink;
}

export const securityKeys: SecurityKey[] = [
  {
    name: 'YubiKey 5C Nano',
    format: 'USB-C nano',
    photo: yubikeyNano,
    alt: 'A short USB-C plug with a narrow black touch surface.',
    description: 'Its low profile lets you leave it in a laptop’s USB-C port and touch it to sign in. Choose firmware 5.7 or later for 100 passkey slots.',
    shop: { label: 'Buy from Yubico', url: 'https://www.yubico.com/product/yubikey-5-series/yubikey-5c-nano/' },
  },
  {
    name: 'Google Titan Security Key',
    format: 'USB-C and NFC',
    photo: googleTitan,
    alt: 'A white USB-C key with a touch button and a keyring hole.',
    description: 'Choose the USB-C/NFC model to plug it into a computer or tap it against a compatible phone. It holds 250 passkeys.',
    shop: { label: 'Buy from the Google Store', url: 'https://store.google.com/product/titan_security_key' },
  },
  {
    name: 'Token2 PIN+ FIDO2 NFC Card Release3.3',
    format: 'Wallet-size NFC card',
    photo: token2Card,
    alt: 'A flat white card with rounded corners and a QR code.',
    description: 'This card holds 300 passkeys and fits in a wallet. Tap it against a compatible phone.',
    shop: { label: 'Buy from Token2', url: 'https://www.token2.com/shop/products/t2f2-nfc-card-pin-release3-nonbranded-and-printable' },
  },
];
