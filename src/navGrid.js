// =============================================================================
// NavGrid — grille d'occupation et recherche de chemin (BFS)
// -----------------------------------------------------------------------------
// Le monde est découpé en cases de `cell` px. Une case est bloquée si son centre
// est à moins de (r + clearance) d'un obstacle : `clearance` est la demi-largeur
// de ce qui doit passer (un chameau et sa marge). Une case libre est donc un
// endroit où la caravane tient.
// Sert à deux choses :
//   • vérifier à la génération qu'un chemin existe de A à B (sinon on régénère) ;
//   • planifier l'itinéraire du pilote automatique (démo).
// BFS 8-connexe (une diagonale n'est permise que si les deux cases voisines
// orthogonales sont libres : pas de passage en biais entre deux rochers).
// Toutes les allocations ont lieu à la construction ou à la recherche, jamais
// pendant la boucle de jeu.
// =============================================================================

class NavGrid {
  // blockers : listes d'objets { pos, r } (rochers, remparts, dunes…)
  constructor(w, h, cell, blockers, clearance) {
    this.cell = cell;
    this.cols = Math.ceil(w / cell);
    this.rows = Math.ceil(h / cell);
    const n = this.cols * this.rows;
    this.blocked = new Uint8Array(n);
    // Bords du monde bloqués
    for (let i = 0; i < this.cols; i++) {
      this.blocked[i] = 1;
      this.blocked[(this.rows - 1) * this.cols + i] = 1;
    }
    for (let j = 0; j < this.rows; j++) {
      this.blocked[j * this.cols] = 1;
      this.blocked[j * this.cols + this.cols - 1] = 1;
    }
    for (const list of blockers) for (const o of list) this._mark(o, clearance);
  }

  _mark(o, clearance) {
    const c = this.cell;
    const R = o.r + clearance;
    const i0 = Math.max(0, Math.floor((o.pos.x - R) / c));
    const i1 = Math.min(this.cols - 1, Math.floor((o.pos.x + R) / c));
    const j0 = Math.max(0, Math.floor((o.pos.y - R) / c));
    const j1 = Math.min(this.rows - 1, Math.floor((o.pos.y + R) / c));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * c - o.pos.x;
        const dy = (j + 0.5) * c - o.pos.y;
        if (dx * dx + dy * dy < R * R) this.blocked[j * this.cols + i] = 1;
      }
    }
  }

  index(x, y) {
    const i = constrain(Math.floor(x / this.cell), 0, this.cols - 1);
    const j = constrain(Math.floor(y / this.cell), 0, this.rows - 1);
    return j * this.cols + i;
  }

  // Case libre la plus proche de (x, y), cherchée en carrés concentriques ; −1 si aucune
  nearestFree(x, y, maxRing = 12) {
    const ci = constrain(Math.floor(x / this.cell), 0, this.cols - 1);
    const cj = constrain(Math.floor(y / this.cell), 0, this.rows - 1);
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let j = cj - ring; j <= cj + ring; j++) {
        for (let i = ci - ring; i <= ci + ring; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== ring) continue;
          if (i < 0 || j < 0 || i >= this.cols || j >= this.rows) continue;
          if (!this.blocked[j * this.cols + i]) return j * this.cols + i;
        }
      }
    }
    return -1;
  }

  // Chemin (liste de points monde, centres de cases) de (ax, ay) à (bx, by), ou null
  bfs(ax, ay, bx, by) {
    const start = this.nearestFree(ax, ay);
    const goal = this.nearestFree(bx, by);
    if (start < 0 || goal < 0) return null;
    const cols = this.cols;
    const n = this.blocked.length;
    const prev = new Int32Array(n).fill(-1);
    const queue = new Int32Array(n);
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    prev[start] = start;
    while (head < tail) {
      const cur = queue[head++];
      if (cur === goal) break;
      const ci = cur % cols;
      const cj = (cur - ci) / cols;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (di === 0 && dj === 0) continue;
          const i = ci + di;
          const j = cj + dj;
          if (i < 0 || j < 0 || i >= cols || j >= this.rows) continue;
          const k = j * cols + i;
          if (this.blocked[k] || prev[k] !== -1) continue;
          // Diagonale : les deux cases orthogonales doivent être libres
          if (di !== 0 && dj !== 0 && (this.blocked[cj * cols + i] || this.blocked[j * cols + ci])) continue;
          prev[k] = cur;
          queue[tail++] = k;
        }
      }
    }
    if (prev[goal] === -1) return null;
    const path = [];
    for (let k = goal; ; k = prev[k]) {
      path.push({ x: ((k % cols) + 0.5) * this.cell, y: (Math.floor(k / cols) + 0.5) * this.cell });
      if (k === start) break;
    }
    return path.reverse();
  }

  // Lissage par « tirer la ficelle » : depuis chaque point retenu, on saute au
  // point le plus lointain du chemin encore visible (clear(a, b) vrai).
  static simplify(path, clear) {
    if (path.length <= 2) return path.slice();
    const out = [path[0]];
    let i = 0;
    while (i < path.length - 1) {
      let j = i + 1;
      while (j + 1 < path.length && clear(path[i], path[j + 1])) j++;
      out.push(path[j]);
      i = j;
    }
    return out;
  }
}
