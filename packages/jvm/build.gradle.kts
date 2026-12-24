plugins {
    java
    kotlin("jvm") version "1.9.25"
}
group = "com.blastoinc"
version = "0.1.0"
repositories { mavenCentral() }
java {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
}
tasks.withType<org.jetbrains.kotlin.gradle.tasks.KotlinCompile>().configureEach {
    kotlinOptions.jvmTarget = "11"
}
dependencies {
    compileOnly("jakarta.servlet:jakarta.servlet-api:6.0.0")
    compileOnly("org.springframework:spring-web:6.2.8")
    compileOnly("jakarta.ws.rs:jakarta.ws.rs-api:3.1.0")
    compileOnly("jakarta.inject:jakarta.inject-api:2.0.1")
    compileOnly("io.ktor:ktor-server-core-jvm:2.3.13")
    compileOnly("org.jetbrains.kotlin:kotlin-stdlib:1.9.25")
    testImplementation("jakarta.servlet:jakarta.servlet-api:6.0.0")
    testImplementation("org.springframework:spring-web:6.2.8")
    testImplementation("jakarta.ws.rs:jakarta.ws.rs-api:3.1.0")
    testImplementation("jakarta.inject:jakarta.inject-api:2.0.1")
    testImplementation("io.ktor:ktor-server-core-jvm:2.3.13")
    testImplementation("org.jetbrains.kotlin:kotlin-stdlib:1.9.25")
    testImplementation("org.junit.jupiter:junit-jupiter:5.11.4")
    testImplementation("org.glassfish.jersey.core:jersey-common:3.1.10")
    testImplementation("io.ktor:ktor-server-test-host-jvm:2.3.13")
}
tasks.test { useJUnitPlatform() }
