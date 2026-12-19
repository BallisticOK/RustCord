package main

import (
	"os"
	path "path/filepath"
	"strings"
	"testing"
)

func TestCompareVersions(t *testing.T) {
	for _, c := range []struct {
		a, b string
		want int
	}{{"2.0.101989", "2.0.99999", 1}, {"1.4.9", "1.4.10", -1}, {"1.4.0", "1.4.0", 0}, {"1.0.0", "", 1}} {
		if got := compareVersions(c.a, c.b); got != c.want {
			t.Errorf("%s vs %s: got %d, want %d", c.a, c.b, got, c.want)
		}
	}
}

func TestFindPhoenix(t *testing.T) {
	dir := t.TempDir()
	if v := findPhoenix(dir); v != "" {
		t.Fatalf("found %q in an empty folder", v)
	}
	for _, v := range []string{"2.0.99999", "2.0.101989"} {
		_ = os.MkdirAll(path.Join(dir, "phoenix-"+v), 0755)
		_ = os.WriteFile(path.Join(dir, "phoenix-"+v, "Discord.exe"), nil, 0644)
	}
	// Still downloading: a folder without the program
	_ = os.MkdirAll(path.Join(dir, "phoenix-2.0.999999"), 0755)
	// Discord's data folder
	_ = os.MkdirAll(path.Join(dir, "phoenix"), 0755)
	if v := findPhoenix(dir); v != "2.0.101989" {
		t.Errorf("got %q", v)
	}
	if opensPhoenix(dir) {
		t.Error("no launcher settings yet")
	}
	_ = os.WriteFile(path.Join(dir, "launcher_settings.toml"), []byte("distribution = \"phoenix\"\r\n"), 0644)
	if !opensPhoenix(dir) {
		t.Error("the launcher opens the new app")
	}
}

func TestPickPhoenixRelease(t *testing.T) {
	type asset = struct {
		Name        string `json:"name"`
		DownloadURL string `json:"browser_download_url"`
	}
	rel := &GithubRelease{Assets: []asset{
		{"RustCord_1.4.9_x64-setup.exe", "old"}, {"RustCord_1.4.10_x64-setup.exe", "new"},
		{"RustCord_1.4.10_amd64.deb", "deb"},
	}}
	if got := pickPhoenixRelease(rel); got.URL != "" {
		t.Error("offered a download without checksums")
	}
	rel.Assets = append(rel.Assets, asset{"SHA256SUMS", "sums"})
	if got := pickPhoenixRelease(rel); got.URL != "new" || got.Version != "1.4.10" || got.SumsURL != "sums" {
		t.Errorf("got %+v", got)
	}
}

func TestFindChecksum(t *testing.T) {
	hash := strings.Repeat("aB", 32)
	list := hash + "  a.exe\n" + strings.Repeat("0", 64) + " *b.exe\nshort  c.exe\n"
	if got := findChecksum(strings.NewReader(list), "a.exe"); got != strings.ToLower(hash) {
		t.Errorf("got %q", got)
	}
	if findChecksum(strings.NewReader(list), "b.exe") == "" || findChecksum(strings.NewReader(list), "c.exe") != "" {
		t.Error("wrong checksum lines")
	}
}
