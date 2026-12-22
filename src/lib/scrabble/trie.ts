const ALPHABET_SIZE = 26;
const STRIDE = ALPHABET_SIZE + 1; // 0..25 = children, 26 = isWord flag
const CHAR_A = 65;

export class ScrabbleTrie {
  private data: Int32Array;
  private nodeCount = 1; // Node 0 is root
  private capacity: number;
  public wordCount = 0;

  constructor(initialCapacity = 16384) {
    this.capacity = initialCapacity;
    this.data = new Int32Array(initialCapacity * STRIDE);
  }

  private ensureCapacity(needed: number): void {
    if (needed <= this.capacity) return;
    let nextCap = this.capacity * 2;
    while (nextCap < needed) {
      nextCap *= 2;
    }
    const nextData = new Int32Array(nextCap * STRIDE);
    nextData.set(this.data);
    this.data = nextData;
    this.capacity = nextCap;
  }

  public insert(rawWord: string): void {
    const word = rawWord.trim().toUpperCase();
    if (word.length < 2) return;

    let node = 0;
    for (let i = 0; i < word.length; i++) {
      const code = word.charCodeAt(i) - CHAR_A;
      if (code < 0 || code >= ALPHABET_SIZE) return;

      const offset = node * STRIDE + code;
      let child = this.data[offset];
      if (child === 0) {
        child = this.nodeCount++;
        this.ensureCapacity(this.nodeCount);
        this.data[offset] = child;
      }
      node = child;
    }

    const termOffset = node * STRIDE + ALPHABET_SIZE;
    if (this.data[termOffset] === 0) {
      this.data[termOffset] = 1;
      this.wordCount++;
    }
  }

  public getChild(node: number, charIndex: number): number {
    if (node < 0 || charIndex < 0 || charIndex >= ALPHABET_SIZE) return 0;
    return this.data[node * STRIDE + charIndex];
  }

  public isTerminal(node: number): boolean {
    if (node <= 0) return false;
    return this.data[node * STRIDE + ALPHABET_SIZE] === 1;
  }

  public walk(startNode: number, text: string): number {
    let node = startNode;
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i) - CHAR_A;
      if (code < 0 || code >= ALPHABET_SIZE) return -1;
      node = this.data[node * STRIDE + code];
      if (node === 0) return -1;
    }
    return node;
  }

  public hasWord(rawWord: string): boolean {
    const word = rawWord.trim().toUpperCase();
    if (word.length < 2) return false;
    const node = this.walk(0, word);
    return node > 0 && this.isTerminal(node);
  }
}

export function buildTrieFromWords(words: Iterable<string>, estimatedNodes = 450000): ScrabbleTrie {
  const trie = new ScrabbleTrie(estimatedNodes);
  for (const w of words) {
    trie.insert(w);
  }
  return trie;
}
