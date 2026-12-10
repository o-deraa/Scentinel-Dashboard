import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "@supabase/supabase-js";

// vi.mock is hoisted above the imports, so its factory may only touch values
// created by vi.hoisted.
const { mockClient, mockSession } = vi.hoisted(() => ({
  mockSession: {
    access_token: "jwt-token-abc",
    user: { email: "operator@example.test" },
  } as unknown as Session,
  mockClient: {
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
      signInWithPassword: vi.fn(),
      signOut: vi.fn(),
    },
  },
}));

vi.mock("./supabase", () => ({
  authConfigured: true,
  supabase: mockClient,
}));

import { AuthProvider, useAuth } from "./auth";
import { App } from "./App";
import { authToken, setAuthToken } from "./api";

function Probe() {
  const a = useAuth();
  return (
    <div>
      <span data-testid="state">{a.session ? `in:${a.email}` : "out"}</span>
      <span data-testid="err">{a.error ?? ""}</span>
      <button onClick={() => void a.signIn("operator@example.test", "secret")}>login</button>
      <button onClick={() => void a.signOut()}>logout</button>
    </div>
  );
}

describe("Supabase auth", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setAuthToken(null);
  });

  it("shows the login screen when there is no session", async () => {
    mockClient.auth.getSession.mockResolvedValue({ data: { session: null } });
    render(<AuthProvider><App /></AuthProvider>);
    expect(await screen.findByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
  });

  it("restores an existing session and injects its token", async () => {
    mockClient.auth.getSession.mockResolvedValue({ data: { session: mockSession } });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe(
      "in:operator@example.test"));
    expect(authToken()).toBe("jwt-token-abc");
  });

  it("signs in with email and password, then clears on logout", async () => {
    mockClient.auth.getSession.mockResolvedValue({ data: { session: null } });
    mockClient.auth.signInWithPassword.mockResolvedValue({
      data: { session: mockSession }, error: null,
    });
    mockClient.auth.signOut.mockResolvedValue({ error: null });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("out"));

    await userEvent.click(screen.getByRole("button", { name: "login" }));
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe(
      "in:operator@example.test"));
    expect(mockClient.auth.signInWithPassword).toHaveBeenCalledWith({
      email: "operator@example.test", password: "secret",
    });

    await userEvent.click(screen.getByRole("button", { name: "logout" }));
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("out"));
    expect(authToken()).toBe("dev");
  });

  it("surfaces a rejected sign-in instead of pretending", async () => {
    mockClient.auth.getSession.mockResolvedValue({ data: { session: null } });
    mockClient.auth.signInWithPassword.mockResolvedValue({
      data: { session: null }, error: { message: "Invalid login credentials" },
    });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("out"));
    await userEvent.click(screen.getByRole("button", { name: "login" }));
    await waitFor(() =>
      expect(screen.getByTestId("err").textContent).toBe("Invalid login credentials"));
  });

  it("explains an expired session", async () => {
    mockClient.auth.getSession.mockResolvedValue({ data: { session: mockSession } });
    let handler: ((event: string, s: Session | null) => void) | undefined;
    (mockClient.auth.onAuthStateChange as unknown as {
      mockImplementation: (cb: unknown) => void;
    }).mockImplementation((cb: unknown) => {
      handler = cb as (event: string, s: Session | null) => void;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId("state").textContent).toBe("in:operator@example.test"));
    handler?.("SIGNED_OUT", null);
    await waitFor(() => expect(screen.getByTestId("err").textContent).toMatch(/expired/i));
    expect(screen.getByTestId("state").textContent).toBe("out");
  });
});
