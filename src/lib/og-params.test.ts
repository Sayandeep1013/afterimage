import { describe, expect, it } from "vitest";
import { ogScores } from "./og-params";

const read = (query: string) => ogScores(new URLSearchParams(query));

describe("ogScores", () => {
  it("shows no score when the link carries none", () => {
    expect(read("game=color")).toEqual({ total: null, scores: [] });
    expect(read("game=color&total=&scores=")).toEqual({ total: null, scores: [] });
  });

  it("keeps a real zero", () => {
    expect(read("total=0&scores=0,0,0,0,0")).toEqual({ total: 0, scores: [0, 0, 0, 0, 0] });
  });

  it("reads a challenge card and drops bad values", () => {
    expect(read("total=41.2&scores=9.1,8,,7.5,x,11,9.9,6.7,5")).toEqual({
      total: 41.2,
      scores: [9.1, 8, 7.5, 9.9, 6.7],
    });
    expect(read("total=51").total).toBeNull();
    expect(read("total=abc").total).toBeNull();
  });
});
