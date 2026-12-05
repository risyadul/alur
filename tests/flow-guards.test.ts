import { describe, expect, it, vi } from "vitest";
import { createSubmitGuard } from "../lib/flow-ops";

describe("createSubmitGuard", () => {
  it("blocks concurrent double submits while a create is in flight", async () => {
    const guard = createSubmitGuard();
    let resolveFirst!: (value: string) => void;
    const createFlow = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const first = guard.run(() => createFlow());
    expect(guard.isInFlight()).toBe(true);

    const second = guard.run(() => createFlow());
    expect(await second).toBeUndefined();
    expect(createFlow).toHaveBeenCalledTimes(1);

    resolveFirst("flow-1");
    expect(await first).toBe("flow-1");
    expect(guard.isInFlight()).toBe(false);
  });

  it("releases the guard after a failure so the user can retry", async () => {
    const guard = createSubmitGuard();
    const createFlow = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce("flow-2");

    await expect(guard.run(() => createFlow())).rejects.toThrow("network");
    expect(guard.isInFlight()).toBe(false);

    expect(await guard.run(() => createFlow())).toBe("flow-2");
    expect(createFlow).toHaveBeenCalledTimes(2);
  });
});
