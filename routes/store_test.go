package routes

import (
	"crypto/ed25519"
	"testing"
)

func TestParseStoreMeta(t *testing.T) {
	code := "/**\n * @name My Cool Plugin\n * @description Does a thing\n * @version 1.2.0\n * @permissions commands, network\n * @network api.example.com *.cdn.example.com\n */\nexport default {}"
	meta, err := parseStoreMeta(code)
	if err != nil {
		t.Fatal(err)
	}
	if meta.Name != "My Cool Plugin" || meta.Version != "1.2.0" || len(meta.Permissions) != 2 || len(meta.Network) != 2 {
		t.Fatalf("bad meta %+v", meta)
	}
	if storeSlug(meta.Name) != "my-cool-plugin" {
		t.Fatalf("bad slug %q", storeSlug(meta.Name))
	}

	for _, bad := range []string{
		"export default {}",
		"/** @name X */",
		"/**\n * @name X\n * @description d\n * @version 1\n * @permissions root\n */",
		"/**\n * @name X\n * @description d\n * @version 1\n * @network http://evil\n */",
		"/**\n * @name X\n * @description d\n * @version 1 beta\n */",
	} {
		if _, err := parseStoreMeta(bad); err == nil {
			t.Errorf("expected an error for %q", bad)
		}
	}
}

func TestStoreSignature(t *testing.T) {
	pub, priv, _ := ed25519.GenerateKey(nil)
	msg := storeSignedMessage("my-plugin", "plugin", "1.0.0", "abc")
	if msg != "rustcord-store:v1:my-plugin:plugin:1.0.0:abc" {
		t.Fatalf("signed message format changed: %s", msg)
	}
	if !ed25519.Verify(pub, []byte(msg), ed25519.Sign(priv, []byte(msg))) {
		t.Fatal("signature didn't verify")
	}
}
