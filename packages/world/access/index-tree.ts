/** Persistent AVL nodes. Unchanged subtrees are shared by old and new read views. */
interface Node<T> {
  readonly key: string; readonly value: T; readonly left: Node<T> | undefined; readonly right: Node<T> | undefined; readonly height: number;
}

/** @param node - Subtree. @returns Height, zero for empty. */
function height<T>(node: Node<T> | undefined): number { return node?.height ?? 0; }

/** @param key - Ordered key. @param value - Immutable value. @param left - Left subtree. @param right - Right subtree. @returns New immutable node. */
function node<T>(key: string, value: T, left: Node<T> | undefined, right: Node<T> | undefined): Node<T> {
  return Object.freeze({ key, value, left, right, height: 1 + Math.max(height(left), height(right)) });
}

/** @param root - Left-heavy node. @returns Rotated immutable subtree. */
function rotateRight<T>(root: Node<T>): Node<T> {
  const pivot = root.left;
  if (pivot === undefined) throw new Error("Invalid AVL right rotation");
  return node(pivot.key, pivot.value, pivot.left, node(root.key,root.value,pivot.right,root.right));
}

/** @param root - Right-heavy node. @returns Rotated immutable subtree. */
function rotateLeft<T>(root: Node<T>): Node<T> {
  const pivot = root.right;
  if (pivot === undefined) throw new Error("Invalid AVL left rotation");
  return node(pivot.key,pivot.value,node(root.key,root.value,root.left,pivot.left),pivot.right);
}

/** @param root - Updated subtree. @returns Height-balanced subtree. */
function balance<T>(root: Node<T>): Node<T> {
  const delta = height(root.left)-height(root.right);
  if (delta>1 && root.left!==undefined) {
    const left=root.left;
    return rotateRight(height(left.right)>height(left.left) ? node(root.key,root.value,rotateLeft(left),root.right) : root);
  }
  if (delta< -1 && root.right!==undefined) {
    const right=root.right;
    return rotateLeft(height(right.left)>height(right.right) ? node(root.key,root.value,root.left,rotateRight(right)) : root);
  }
  return root;
}

/** @param root - Previous subtree. @param key - Ordered key. @param value - Immutable value. @returns New root sharing untouched branches. */
function insert<T>(root: Node<T> | undefined,key:string,value:T): Node<T> {
  if(root===undefined) return node(key,value,undefined,undefined);
  if(key===root.key) return node(key,value,root.left,root.right);
  return balance(key<root.key ? node(root.key,root.value,insert(root.left,key,value),root.right) : node(root.key,root.value,root.left,insert(root.right,key,value)));
}

/** @param root - Existing subtree. @param key - Key to remove. @returns New balanced subtree. */
function remove<T>(root:Node<T>|undefined,key:string):Node<T>|undefined {
  if(root===undefined)return undefined;
  if(key<root.key)return balance(node(root.key,root.value,remove(root.left,key),root.right));
  if(key>root.key)return balance(node(root.key,root.value,root.left,remove(root.right,key)));
  if(root.left===undefined)return root.right;
  if(root.right===undefined)return root.left;
  let successor=root.right;
  while(successor.left!==undefined)successor=successor.left;
  return balance(node(successor.key,successor.value,root.left,remove(root.right,successor.key)));
}

/** Immutable ordered index with logarithmic updates; values must already be immutable. */
export class PersistentIndex<T> {
  /** @param root - Internal root, empty for a fresh index. */
  private constructor(private readonly root: Node<T> | undefined) { Object.freeze(this); }
  /** @returns Empty persistent index. */
  public static empty<T>(): PersistentIndex<T> { return new PersistentIndex<T>(undefined); }
  /** @param key - Exact key. @returns Stored value or undefined. */
  public get(key:string): T | undefined {
    let cursor=this.root;
    while(cursor!==undefined) {
      if(cursor.key===key) return cursor.value;
      cursor=key<cursor.key ? cursor.left : cursor.right;
    }
    return undefined;
  }
  /** @param key - Exact key. @param value - Immutable value. @returns New index, previous version unchanged. */
  public set(key:string,value:T): PersistentIndex<T> { return new PersistentIndex(insert(this.root,key,value)); }
  /** @param key - Exact key. @returns New index without key; old snapshots retain it. */
  public delete(key:string):PersistentIndex<T> { return new PersistentIndex(remove(this.root,key)); }
  /**
   * Bounded sorted prefix read with optional exclusive cursor. Skips unrelated
   * branches instead of enumerating the whole index; collects at most limit rows.
   * @param prefix - Required prefix. @param after - Exclusive cursor. @param limit - Maximum rows.
   * @returns Matching immutable key/value pairs.
   */
  public page(prefix:string,after:string|undefined,limit:number): readonly (readonly [string,T])[] {
    const rows: (readonly [string,T])[]=[];
    const visit=(current:Node<T>|undefined):void=>{
      if(current===undefined||rows.length>=limit)return;
      const key=current.key;
      if(key>=prefix && (after===undefined||key>after)) visit(current.left);
      if(rows.length>=limit)return;
      if(key.startsWith(prefix)&&(after===undefined||key>after)) rows.push([key,current.value]);
      if(key<prefix||key.startsWith(prefix)) visit(current.right);
    };
    visit(this.root);
    return rows;
  }
}
