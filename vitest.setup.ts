import { createElement, type ImgHTMLAttributes } from "react";
import { beforeEach, vi } from "vitest";
import { createLedgerFetch } from "./test-utils/ledger-fetch";

type NextImageMockProps = ImgHTMLAttributes<HTMLImageElement> & {
  fill?: boolean;
  priority?: boolean;
};

vi.mock("next/image", () => ({
  default: ({ fill, priority, ...props }: NextImageMockProps) => {
    void fill;
    void priority;
    return createElement("img", props);
  },
}));

beforeEach(() => {
  vi.stubGlobal("fetch", createLedgerFetch());
});
