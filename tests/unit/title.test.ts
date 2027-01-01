import { expect, test } from "vitest";
import { TITLE } from "../../src/title";

test("the page is named Faultline", () => {
  expect(TITLE).toBe("Faultline");
});
