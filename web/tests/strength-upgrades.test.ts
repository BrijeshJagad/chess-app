import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { lookupOpeningBook, getOpeningBookStats } from '../backend/bots/openingBook';
import { countPiecesOnBoard } from '../backend/bots/tablebase';

describe('Strength upgrades (opening book & tablebase helpers)', () => {
  it('opening book has curated positions and returns legal moves', () => {
    const stats = getOpeningBookStats();
    assert.ok(stats.positions >= 100, `Expected >= 100 book positions, got ${stats.positions}`);
    assert.ok(stats.lines >= 20, `Expected >= 20 book lines, got ${stats.lines}`);

    const startFen = new Chess().fen();
    const hit = lookupOpeningBook(startFen, () => 0);
    assert.ok(hit !== null);
    const legal = new Chess(startFen).moves({ verbose: true }).map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
    assert.ok(legal.includes(hit.uci), `Book move ${hit.uci} must be legal`);

    // Sicilian Najdorf after 1.e4 c5 2.Nf3 d6 3.d4 cxd4 4.Nxd4 Nf6 5.Nc3 a6
    const najdorf = new Chess();
    for (const san of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6']) {
      najdorf.move(san);
    }
    const nHit = lookupOpeningBook(najdorf.fen(), () => 0);
    assert.ok(nHit !== null);
    assert.match(nHit.openingName, /Sicilian Najdorf/i);
  });

  it('countPiecesOnBoard counts pieces accurately for Syzygy gating', () => {
    assert.equal(countPiecesOnBoard(new Chess().fen()), 32);
    assert.equal(countPiecesOnBoard('8/8/8/8/4k3/8/4P3/4K3 w - - 0 1'), 3);
    assert.equal(countPiecesOnBoard('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1'), 3);
  });
});
