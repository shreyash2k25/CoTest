import { describe, expect, it } from "vitest";
import { assertPublicUrl } from "../src/modules/crawler/ssrf.js";

const resolveTo = (...addresses: string[]) => async () => addresses;

describe("assertPublicUrl", () => {
  it.each([
    "http://127.0.0.1/",
    "http://10.1.2.3/",
    "http://172.16.5.5/",
    "http://172.31.255.255/",
    "http://192.168.0.1/",
    "http://169.254.169.254/latest/meta-data/",
    "http://0.0.0.0/",
    "http://100.64.0.1/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00::1]/",
    "http://[fe80::1]/",
    "http://2130706433/",
    "http://0x7f000001/",
  ])("blocks %s", async (url) => {
    await expect(assertPublicUrl(url)).rejects.toMatchObject({ status: 400 });
  });

  it.each(["ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "not a url"])("rejects %s", async (url) => {
    await expect(assertPublicUrl(url, { resolve: resolveTo("93.184.216.34") })).rejects.toMatchObject({ status: 400 });
  });

  it("rejects credentials in the URL", async () => {
    await expect(assertPublicUrl("http://user:pw@93.184.216.34/")).rejects.toMatchObject({ status: 400 });
  });

  it("blocks a hostname that resolves to a private address", async () => {
    await expect(assertPublicUrl("http://internal.example/", { resolve: resolveTo("10.0.0.5") })).rejects.toMatchObject({ status: 400 });
  });

  it("blocks when any one resolved address is private", async () => {
    await expect(
      assertPublicUrl("http://mixed.example/", { resolve: resolveTo("93.184.216.34", "127.0.0.1") }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("rejects a host that does not resolve", async () => {
    const fail = async () => {
      throw new Error("ENOTFOUND");
    };
    await expect(assertPublicUrl("http://nope.example/", { resolve: fail })).rejects.toMatchObject({ status: 400 });
  });

  it.each(["http://8.8.8.8/", "http://172.32.0.1/", "https://[2606:4700:4700::1111]/"])("allows public address %s", async (url) => {
    await expect(assertPublicUrl(url)).resolves.toBeInstanceOf(URL);
  });

  it("allows a hostname that resolves to a public address", async () => {
    await expect(assertPublicUrl("https://example.com/", { resolve: resolveTo("93.184.216.34") })).resolves.toBeInstanceOf(URL);
  });

  it("allowPrivate lets localhost through but still rejects non-http schemes", async () => {
    await expect(assertPublicUrl("http://127.0.0.1:3000/", { allowPrivate: true })).resolves.toBeInstanceOf(URL);
    await expect(assertPublicUrl("file:///etc/passwd", { allowPrivate: true })).rejects.toMatchObject({ status: 400 });
  });
});
