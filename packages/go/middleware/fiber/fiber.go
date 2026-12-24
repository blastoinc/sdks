package fiber

import (
	blasto "github.com/blastoinc/sdks/packages/go"
)

type Context interface{ Next() error }

func Handle(c *blasto.Client, ctx Context, status func() int) error {
	defer func() {
		if v := recover(); v != nil {
			c.ReportPanic(v)
			panic(v)
		}
	}()
	err := ctx.Next()
	if err != nil {
		c.ReportError(err)
	} else {
		c.Observe(status)
	}
	return err
}
