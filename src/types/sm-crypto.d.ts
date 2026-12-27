declare module 'sm-crypto' {
  export const sm2: {
    generateKeyPairHex: () => { publicKey: string; privateKey: string };
    doEncrypt: (msg: string, publicKey: string, cipherMode?: 0 | 1) => string;
    doDecrypt: (encryptData: string, privateKey: string, cipherMode?: 0 | 1) => string;
    doSignature: (msg: string, privateKey: string, options?: { hash?: boolean; der?: boolean }) => string;
    doVerifySignature: (
      msg: string,
      signHex: string,
      publicKey: string,
      options?: { hash?: boolean; der?: boolean }
    ) => boolean;
  };
  export function sm3(input: string, options?: { mode?: 'hmac'; key?: string }): string;
  export const sm4: {
    encrypt: (msg: string | number[], key: string, options?: { padding?: 'none'; mode?: 'ecb' | 'cbc'; iv?: string }) => string;
    decrypt: (cipher: string, key: string, options?: { mode?: 'ecb' | 'cbc'; iv?: string }) => string;
  };
}
