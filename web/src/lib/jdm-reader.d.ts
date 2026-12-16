declare module '#jdm-reader' {
  export type Member = { name: string; bytes: Uint8Array };
  export function readCompact(input: Uint8Array): Promise<Member[]>;
  export interface Archive {
    files: readonly { name: string; count: number; size: number; sha256: string }[];
    get(name: string, number: number): Promise<Uint8Array>;
    close(): void;
  }
  export const JDM: { open(file: File): Promise<Archive> };
}
