package gin

import (
	blasto "github.com/blastoinc/sdks/packages/go"
)

type Context interface{ Next() }

// Handle accepts a bound Writer.Status to avoid importing Gin.
func Handle(c *blasto.Client, ctx Context, status func() int) {
	defer func() {
		if v := recover(); v != nil {
			c.ReportPanic(v)
			panic(v)
		}
	}()
	ctx.Next()
	c.Observe(status)
}
