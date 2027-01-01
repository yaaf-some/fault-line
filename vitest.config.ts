import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts", "src/**/*.test.ts"],
    // A test that asserts nothing fails.
    expect: { requireAssertions: true },
  },
});
