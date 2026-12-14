// These fetches run at build time only.

export async function fetchOk(url: string, init: RequestInit = {}) {
    const res = await fetch(url, init);
    if (!res.ok) {
        const body = await res.text().catch(() => "Unknown Error");
        throw new Error(`Failed to fetch ${url}: ${res.status} ${res.statusText}\n${body}`);
    }
    return res;
}

export async function fetchJson<T>(url: string) {
    return (await fetchOk(url)).json() as Promise<T>;
}
