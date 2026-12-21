package iddsession

import (
	"encoding/json"
	"os"
	"os/exec"
	"strings"
	"testing"
)

// The CLI owns the parser. Resume the states it settles for the same
// outputs as idd-facts.test.js, including checks with no known count.
func TestResumeCheckCounts(t *testing.T) {
	data, err := os.ReadFile("../testdata/check-counts.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []struct {
		Lines []string
		Tests *int
	}
	if err := json.Unmarshal(data, &cases); err != nil {
		t.Fatal(err)
	}
	const script = `
 const {testCounts} = require("../../scripts/lib/idd-facts.js");
 const {settleChecks} = require("../../scripts/lib/idd-check.js");
 const cases = require("../testdata/check-counts.json");
 const states = cases.map(({lines}) => {
   const run = {id:"run-1", tree:"current", exit_code:0, ...testCounts(lines)};
   const state = {runs:[run], evidence:[], obligations:[{id:"checks-pass", status:"pending"}]};
   return settleChecks(state, {tree:run.tree, runIds:[run.id]}).state;
 });
 console.log(JSON.stringify(states));`
	out, err := exec.Command("node", "-e", script).CombinedOutput()
	if err != nil {
		t.Fatalf("%v: %s", err, out)
	}
	var states []State
	if err := json.Unmarshal(out, &states); err != nil {
		t.Fatal(err)
	}
	if len(states) != len(cases) {
		t.Fatalf("got %d states for %d checks", len(states), len(cases))
	}
	for i, c := range cases {
		step := DescribeStep(&states[i], true)
		if c.Tests != nil && *c.Tests == 0 {
			if !strings.Contains(step, "Satisfy `checks-pass`") {
				t.Errorf("%q: %s", c.Lines, step)
			}
		} else if !strings.HasPrefix(step, "Close it:") {
			t.Errorf("%q: %s", c.Lines, step)
		}
	}
}
