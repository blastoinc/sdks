package echo

import (
	blasto "github.com/blastoinc/sdks/packages/go"
)

// Handle takes a closure so the host retains its concrete Echo handler type.
func Handle(c *blasto.Client, next func() error, status func() int) error {
	defer func() {
		if v := recover(); v != nil {
			c.ReportPanic(v)
			panic(v)
		}
	}()
	err := next()
	if err != nil {
		c.ReportError(err)
	} else {
		c.Observe(status)
	}
	return err
}
