// Tests first-admin creation, credential handling, locking, and duplicate prevention.
import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";
import pool from "../config/db.js";
import {
  AdminAlreadyInitializedError,
  AdminEmailAlreadyExistsError,
  InvalidAdminCredentialsError,
  initializeFirstAdmin,
} from "../services/adminInitializationService.js";

vi.mock("../config/db.js", () => ({
  default: {
    connect: vi.fn(),
  },
}));

describe("first admin initialization", () => {
  let client;

  beforeEach(() => {
    vi.clearAllMocks();
    client = {
      query: vi.fn(),
      release: vi.fn(),
    };
    pool.connect.mockResolvedValue(client);
  });

  it("creates an ADMIN with a bcrypt-hashed password in a locked transaction", async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            name: "First Admin",
            email: "admin@example.com",
            role: "ADMIN",
          },
        ],
      })
      .mockResolvedValueOnce({ rows: [] });

    const admin = await initializeFirstAdmin({
      name: " First Admin ",
      email: " ADMIN@Example.com ",
      password: "AdminPassword@123",
    });

    expect(admin).toEqual({
      id: 1,
      name: "First Admin",
      email: "admin@example.com",
      role: "ADMIN",
    });
    expect(client.query).toHaveBeenNthCalledWith(1, "BEGIN");
    expect(client.query.mock.calls[1][0]).toMatch(/pg_advisory_xact_lock/i);
    expect(client.query.mock.calls[2][0]).toMatch(
      /SELECT id FROM users WHERE role = \$1/i,
    );
    expect(client.query.mock.calls[2][1]).toEqual(["ADMIN"]);

    const [insertSql, insertValues] = client.query.mock.calls[4];
    expect(insertSql).toMatch(/INSERT INTO users/i);
    expect(insertSql).toMatch(/VALUES\s*\(\$1,\s*\$2,\s*\$3,\s*\$4\)/i);
    expect(insertValues.slice(0, 2)).toEqual([
      "First Admin",
      "admin@example.com",
    ]);
    expect(insertValues[2]).not.toBe("AdminPassword@123");
    expect(insertValues[3]).toBe("ADMIN");
    await expect(
      bcrypt.compare("AdminPassword@123", insertValues[2]),
    ).resolves.toBe(true);
    expect(client.query).toHaveBeenLastCalledWith("COMMIT");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("refuses to create another admin and rolls back", async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(
      initializeFirstAdmin({
        name: "Another Admin",
        email: "another@example.com",
        password: "AdminPassword@123",
      }),
    ).rejects.toBeInstanceOf(AdminAlreadyInitializedError);

    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(client.query.mock.calls.some(([sql]) => /INSERT INTO users/i.test(sql)))
      .toBe(false);
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("refuses a duplicate email and rolls back", async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 2 }] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(
      initializeFirstAdmin({
        name: "First Admin",
        email: "ADMIN@example.com",
        password: "AdminPassword@123",
      }),
    ).rejects.toBeInstanceOf(AdminEmailAlreadyExistsError);

    expect(client.query).toHaveBeenLastCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledOnce();
  });

  it("validates credentials before opening a database connection", async () => {
    await expect(
      initializeFirstAdmin({
        name: "First Admin",
        email: "invalid-email",
        password: "short",
      }),
    ).rejects.toBeInstanceOf(InvalidAdminCredentialsError);

    expect(pool.connect).not.toHaveBeenCalled();
  });
});
