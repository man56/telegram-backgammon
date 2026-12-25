import test from "node:test";
import assert from "node:assert/strict";
import { createInitialState, legalTurns, applyTurn, getWinner } from "../public/game.js";

test("initial position contains 15 checkers per side", () => {
  const s=createInitialState();
  assert.equal(s.points.reduce((a,n)=>a+Math.max(0,n),0),15);
  assert.equal(s.points.reduce((a,n)=>a+Math.max(0,-n),0),15);
});
test("doubles provide four dice", async () => {
  const { rollDice } = await import("../public/game.js");
  assert.deepEqual(rollDice(()=>0),[1,1,1,1]);
});
test("a legal turn consumes dice and changes player", () => {
  const s=createInitialState(); s.dice=[6,1];
  const turns=legalTurns(s,1);
  assert.ok(turns.length>0);
  const next=applyTurn(s,turns[0],1);
  assert.deepEqual(next.dice,[]);
  assert.equal(next.turn,-1);
});
test("winner is detected at fifteen borne-off checkers", () => {
  const s=createInitialState(); s.off["1"]=15;
  assert.equal(getWinner(s),1);
});
