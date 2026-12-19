package installer

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"testing"
)

func TestClientUsesV3PlanAndTierModels(t *testing.T) {
	c := NewClient("C:/repo")
	c.Run = func(_ context.Context, _ string, args []string, _ string, input []byte, out, _ io.Writer) (int, error) {
		if args[1] == "plan" {
			_, _ = out.Write([]byte(`{"version":3,"targets":[]}`))
			return 0, nil
		}
		var got InstallRequest
		if err := json.Unmarshal(input, &got); err != nil {
			t.Fatal(err)
		}
		if got.Version != 3 || got.Target != "codex" || got.Models["premium"] != "gpt-x" || got.Models["cheap"] != "" {
			t.Fatalf("request=%#v", got)
		}
		return 0, nil
	}
	if _, err := c.Plan(context.Background()); err != nil {
		t.Fatal(err)
	}
	request := InstallRequest{Target: "codex", Models: map[string]string{"premium": "gpt-x", "default": "", "cheap": ""}}
	if _, err := c.Install(context.Background(), request, &bytes.Buffer{}, nil); err != nil {
		t.Fatal(err)
	}
}

func TestClientRejectsAnotherProtocolVersion(t *testing.T) {
	c := NewClient("C:/repo")
	c.Run = func(_ context.Context, _ string, _ []string, _ string, _ []byte, out, _ io.Writer) (int, error) {
		_, _ = out.Write([]byte(`{"version":2,"targets":[]}`))
		return 0, nil
	}
	if _, err := c.Plan(context.Background()); err == nil {
		t.Fatal("a v2 plan must be rejected")
	}
}

func TestClientProfileRoundTripAndInstallForwardsProfile(t *testing.T) {
	c := NewClient("C:/repo")
	c.Run = func(_ context.Context, _ string, args []string, _ string, input []byte, out, _ io.Writer) (int, error) {
		switch args[1] {
		case "profile":
			var req ProfileRequest
			if err := json.Unmarshal(input, &req); err != nil {
				t.Fatal(err)
			}
			if req.Version != 3 || req.Action != "save" || req.Name != "rapido" || !req.Activate || req.Roles["worker"].Effort != "low" {
				t.Fatalf("profile req=%#v", req)
			}
			_, _ = out.Write([]byte(`{"version":3,"activeProfile":"rapido","profiles":[{"name":"inferido","builtin":true},{"name":"rapido","roles":{"worker":{"model":"sonnet","effort":"low"}}}],"targets":[]}`))
			return 0, nil
		case "install":
			var req InstallRequest
			if err := json.Unmarshal(input, &req); err != nil {
				t.Fatal(err)
			}
			if req.Profile != "rapido" {
				t.Fatalf("expected profile rapido, got %#v", req)
			}
			return 0, nil
		}
		t.Fatalf("unexpected args=%v", args)
		return 1, nil
	}
	plan, err := c.Profile(context.Background(), ProfileRequest{
		Action:   "save",
		Name:     "rapido",
		Activate: true,
		Roles:    map[string]RoleConfig{"worker": {Model: "sonnet", Effort: "low"}},
	})
	if err != nil {
		t.Fatal(err)
	}
	if plan.ActiveProfile != "rapido" || len(plan.Profiles) != 2 {
		t.Fatalf("plan=%#v", plan)
	}
	if _, err := c.Install(context.Background(), InstallRequest{Target: "claude", Profile: "rapido"}, &bytes.Buffer{}, nil); err != nil {
		t.Fatal(err)
	}
}
