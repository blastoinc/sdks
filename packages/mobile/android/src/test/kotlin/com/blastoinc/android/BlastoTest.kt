package com.blastoinc.android

import org.junit.Test

class BlastoTest {
    @Test fun sanitizedContracts() = ClientChecks.contracts()
    @Test fun offline() = ClientChecks.failures()
    @Test fun crashHandler() = ClientChecks.crashHook()
}
