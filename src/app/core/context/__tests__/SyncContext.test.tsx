import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { App as CapApp } from "@capacitor/app";
import { SyncProvider, useSync } from "../SyncContext";
import {
  addPhoneDataToAccount,
  getLastSyncedAt,
  mustChoose,
  replaceWithAccountData,
  resetSyncState,
  syncNow,
} from "../../services/sync/sync.service";
import { onLocalChange } from "../../services/sync/local-changes";
import { getSyncConsent } from "../../services/sync/sync-consent";

jest.mock("@capacitor/app", () => ({ App: { addListener: jest.fn() } }));
jest.mock("../../services/sync/sync.service", () => ({
  syncNow: jest.fn(),
  resetSyncState: jest.fn(),
  getLastSyncedAt: jest.fn(),
  mustChoose: jest.fn(),
  addPhoneDataToAccount: jest.fn(),
  replaceWithAccountData: jest.fn(),
}));
const mockAuth: { current: { enabled: boolean; user: { id: string } | null } } = {
  current: { enabled: true, user: { id: "u1" } },
};
jest.mock("../../services/sync/local-changes", () => ({ onLocalChange: jest.fn() }));
jest.mock("../AuthContext", () => ({ useAuth: () => mockAuth.current }));

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sync = syncNow as jest.Mock;
let root: Root;
let host: HTMLDivElement;
let latest: ReturnType<typeof useSync>;
let resume: () => void;
let changeListeners: Set<() => void>;

const Probe = () => {
  latest = useSync();
  return null;
};
const render = () =>
  act(async () =>
    root.render(
      <SyncProvider>
        <Probe />
      </SyncProvider>,
    ),
  );
/** Lets pending promise callbacks run. */
const flush = () => act(async () => {});
const advance = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const edit = () =>
  act(async () => {
    changeListeners.forEach((cb) => cb());
  });
const fire = (event: string) =>
  act(async () => {
    window.dispatchEvent(new Event(event));
  });

beforeEach(() => {
  jest.useFakeTimers();
  mockAuth.current = { enabled: true, user: { id: "u1" } };
  sync.mockResolvedValue({ status: "synced", appliedCollections: [] });
  (getLastSyncedAt as jest.Mock).mockReturnValue("2026-11-01T00:00:00.000Z");
  changeListeners = new Set();
  (onLocalChange as jest.Mock).mockImplementation((cb: () => void) => {
    changeListeners.add(cb);
    return () => changeListeners.delete(cb);
  });
  (CapApp.addListener as jest.Mock).mockImplementation((_event: string, cb: () => void) => {
    resume = cb;
    return Promise.resolve({ remove: jest.fn() });
  });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  jest.useRealTimers();
});

describe("SyncProvider", () => {
  it("does nothing and reports off when nobody is signed in", async () => {
    mockAuth.current = { enabled: true, user: null };
    await render();
    await edit();
    await advance(6000);
    expect(sync).not.toHaveBeenCalled();
    expect(latest.active).toBe(false);
    expect(latest.status).toBe("off");
  });

  it("stays off in a build without sign-in configured", async () => {
    mockAuth.current = { enabled: false, user: { id: "u1" } };
    await render();
    await edit();
    await advance(6000);
    expect(sync).not.toHaveBeenCalled();
    expect(latest.status).toBe("off");
  });

  it("syncs once on sign-in, once the user appears", async () => {
    mockAuth.current = { enabled: true, user: null };
    await render();
    await flush();
    expect(sync).not.toHaveBeenCalled();
    expect(latest.active).toBe(false);

    mockAuth.current = { enabled: true, user: { id: "u1" } };
    await render();
    await flush();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledWith("u1");
    expect(latest.active).toBe(true);
    expect(latest.status).toBe("synced");
    expect(latest.lastSyncedAt).toBe("2026-11-01T00:00:00.000Z");
  });

  it("syncs once on a launch that is already signed in", async () => {
    await render();
    await flush();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledWith("u1");
    expect(latest.status).toBe("synced");
  });

  it("syncs 5 s after a local change, and three changes inside 5 s make one sync", async () => {
    await render();
    await flush();
    sync.mockClear();
    await edit();
    await advance(4000);
    expect(sync).not.toHaveBeenCalled();
    await edit();
    await advance(2000);
    await edit();
    await advance(4999);
    expect(sync).not.toHaveBeenCalled();
    await advance(1);
    expect(sync).toHaveBeenCalledTimes(1);
  });

  it("syncs when the app resumes and when the network returns", async () => {
    await render();
    await flush();
    sync.mockClear();
    await act(async () => resume());
    expect(sync).toHaveBeenCalledTimes(1);
    await flush();
    await fire("online");
    expect(sync).toHaveBeenCalledTimes(2);
  });

  it("stops on sign-out without resetting the state, and merges again on the next sign-in", async () => {
    await render();
    await flush();
    mockAuth.current = { enabled: true, user: null };
    await render();
    sync.mockClear();
    await edit();
    await advance(6000);
    await fire("online");
    expect(sync).not.toHaveBeenCalled();
    expect(latest.status).toBe("off");
    expect(resetSyncState).not.toHaveBeenCalled();

    mockAuth.current = { enabled: true, user: { id: "u1" } };
    await render();
    await flush();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(resetSyncState).not.toHaveBeenCalled();
  });

  it("reports offline and error results", async () => {
    sync.mockResolvedValue({ status: "offline" });
    await render();
    await flush();
    expect(latest.status).toBe("offline");
    sync.mockResolvedValue({ status: "error", message: "boom" });
    await act(async () => latest.syncNow());
    await flush();
    expect(latest.status).toBe("error");
  });

  it("syncs the new account after the run in flight for the old one settles", async () => {
    let finishFirst: (r: unknown) => void = () => {};
    sync.mockImplementationOnce(() => new Promise((res) => (finishFirst = res)));
    await render();
    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenLastCalledWith("u1");

    mockAuth.current = { enabled: true, user: { id: "u2" } };
    await render();
    // The engine would hand the second call the first run, so it is not made yet.
    expect(sync).toHaveBeenCalledTimes(1);
    expect(latest.status).toBe("syncing");

    await act(async () => finishFirst({ status: "synced", appliedCollections: [] }));
    await flush();
    expect(sync).toHaveBeenCalledTimes(2);
    expect(sync).toHaveBeenLastCalledWith("u2");
    expect(latest.status).toBe("synced");
  });

  it("runs once more after the run in flight when a local change lands during it", async () => {
    let finishFirst: (r: unknown) => void = () => {};
    sync.mockImplementationOnce(() => new Promise((res) => (finishFirst = res)));
    await render();
    await edit();
    await advance(5000);
    expect(sync).toHaveBeenCalledTimes(1);
    await act(async () => finishFirst({ status: "synced", appliedCollections: [] }));
    await flush();
    expect(sync).toHaveBeenCalledTimes(2);
  });
});

describe("another account's data on the phone", () => {
  beforeEach(() => {
    sync.mockResolvedValue({ status: "choose" });
    (mustChoose as jest.Mock).mockReturnValue(true);
  });

  it("asks once, and later triggers don't bring a closed question back", async () => {
    await render();
    await flush();
    expect(latest.status).toBe("choose");
    expect(latest.choiceOpen).toBe(true);

    await act(async () => latest.closeChoice());
    await act(async () => resume());
    await flush();
    expect(latest.choiceOpen).toBe(false);
    expect(latest.status).toBe("choose");

    await act(async () => latest.openChoice());
    expect(latest.choiceOpen).toBe(true);
  });

  it("closes on sign-out and asks again on the next sign-in", async () => {
    await render();
    await flush();
    mockAuth.current = { enabled: true, user: null };
    await render();
    expect(latest.choiceOpen).toBe(false);
    mockAuth.current = { enabled: true, user: { id: "u1" } };
    await render();
    await flush();
    expect(latest.choiceOpen).toBe(true);
  });

  it.each([
    ["add", addPhoneDataToAccount],
    ["replace", replaceWithAccountData],
  ] as const)("%s runs its action for the signed-in account and closes the question", async (choice, action) => {
    await render();
    await flush();
    (action as jest.Mock).mockResolvedValue({ status: "synced", appliedCollections: [] });
    (mustChoose as jest.Mock).mockReturnValue(false);
    let ok: boolean | undefined;
    await act(async () => {
      ok = await latest.choosePhoneData(choice);
    });
    expect(ok).toBe(true);
    expect(action).toHaveBeenCalledWith("u1");
    expect(latest.choiceOpen).toBe(false);
    expect(latest.status).toBe("synced");
  });

  it("keeps the question open when the answer could not be carried out", async () => {
    await render();
    await flush();
    (replaceWithAccountData as jest.Mock).mockResolvedValue({ status: "offline" });
    let ok: boolean | undefined;
    await act(async () => {
      ok = await latest.choosePhoneData("replace");
    });
    expect(ok).toBe(false);
    expect(latest.choiceOpen).toBe(true);
    expect(latest.status).toBe("choose");
  });
});

describe("consent before the first sync", () => {
  beforeEach(() => {
    localStorage.clear();
    sync.mockResolvedValue({ status: "consent" });
  });

  it("asks, and yes saves the answer and syncs", async () => {
    await render();
    await flush();
    expect(latest.consentOpen).toBe(true);
    sync.mockClear();
    sync.mockResolvedValue({ status: "synced", appliedCollections: [] });
    await act(async () => latest.answerConsent("yes"));
    expect(getSyncConsent("u1")).toBe("yes");
    expect(sync).toHaveBeenCalledTimes(1);
    expect(latest.consentOpen).toBe(false);
    expect(latest.status).toBe("synced");
  });

  it("not now is remembered: later triggers stay quiet, the Account page can reopen it", async () => {
    await render();
    await flush();
    sync.mockClear();
    await act(async () => latest.answerConsent("no"));
    expect(sync).not.toHaveBeenCalled();
    await act(async () => resume());
    await flush();
    expect(latest.consentOpen).toBe(false);
    expect(latest.status).toBe("consent");
    await act(async () => latest.openConsent());
    expect(latest.consentOpen).toBe(true);
  });

  it("closes on sign-out", async () => {
    await render();
    await flush();
    mockAuth.current = { enabled: true, user: null };
    await render();
    expect(latest.consentOpen).toBe(false);
  });
});
