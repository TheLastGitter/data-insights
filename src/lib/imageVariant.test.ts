import test from "node:test";
import assert from "node:assert/strict";
import { clampImageWidth, rewriteImageForWidth } from "./imageVariant";

test("clampImageWidth bounds and sanitizes widths", () => {
  assert.equal(clampImageWidth(NaN), 0);
  assert.equal(clampImageWidth(-5), 0);
  assert.equal(clampImageWidth(99999), 1920);
  assert.equal(clampImageWidth(640.4), 640);
});

test("Wikimedia thumbnails step down to the nearest standard width and never up", () => {
  const big = "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Example.jpg/1280px-Example.jpg";
  assert.equal(
    rewriteImageForWidth(big, 240),
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Example.jpg/250px-Example.jpg",
  );
  assert.equal(
    rewriteImageForWidth(big, 600),
    "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/Example.jpg/960px-Example.jpg",
  );
  const small = "https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Example.jpg/330px-Example.jpg";
  assert.equal(rewriteImageForWidth(small, 1400), small);
});

test("Blogger-style size segments are reduced only when larger than requested", () => {
  const a = "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXs/s1600/photo.jpg";
  assert.equal(rewriteImageForWidth(a, 800), "https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXs/s800/photo.jpg");
  assert.equal(rewriteImageForWidth(a, 1900), a);
  assert.equal(rewriteImageForWidth("https://lh3.googleusercontent.com/abc=s1200", 400), "https://lh3.googleusercontent.com/abc=s400");
});

test("unknown hosts and bad input are returned unchanged", () => {
  assert.equal(rewriteImageForWidth("https://example.com/a.jpg", 300), "https://example.com/a.jpg");
  assert.equal(rewriteImageForWidth("not a url", 300), "not a url");
  assert.equal(rewriteImageForWidth("https://example.com/a.jpg", 0), "https://example.com/a.jpg");
});
