# Java and Kotlin

[Setup and privacy](part2-index.md) · [JVM project](../../packages/jvm/)

## 1. Build for your application

The Java core targets Java 11 and uses `java.net.http.HttpClient`. Use JDK 17 for the full build and Spring 6.
From `packages/jvm` run `mvn install` with Maven 3.9+, or use `gradle build` with Gradle 8.
Maven installs the artifact locally. The Gradle JAR is under `build/libs`.
The full test build requires the provided framework and test artifacts cached or available on first use.

~~~xml
<dependency>
  <groupId>com.blastoinc</groupId>
  <artifactId>blasto-sdk</artifactId>
  <version>0.1.0</version>
</dependency>
~~~

The app supplies whichever framework it uses. For an isolated Java-only build, compile the top-level
`src/main/java/com/blastoinc/sdk/*.java` files with `javac --release 11`.

## 2. Configure once

~~~java
import com.blastoinc.sdk.*;
import java.time.Duration;
import java.util.Map;

BlastoClient client = new BlastoClient(new BlastoConfig(
    System.getenv("BLASTO_CORE_URL"),
    System.getenv("BLASTO_INTAKE_KEY"),
    Duration.ofSeconds(2)));

client.capture(new IntakeEvent("Import failed", Map.of("step", "parse")));
client.captureError(new IllegalStateException("Preview unavailable"));
client.submitBug(new BugReport("Blank page", "Open a saved draft"));
client.submitFeatureRequest(new FeatureRequest("Preview", "Add zoom"));
~~~

Place the statements inside your startup or test method. Calls return `CompletableFuture<Boolean>`.
Avoid blocking the HTTP thread. At the end of a short job, observe the future before shutdown.
Pass small JSON-compatible maps, lists and scalars. Leave them unchanged until delivery completes.

## 3. Register the adapter you use

### Spring Boot 3

Expose a singleton client and a servlet filter as beans in an existing `@Configuration` class.
Boot registers a filter bean with the servlet container.

~~~java
@Bean
BlastoClient blasto() {
    return new BlastoClient(new BlastoConfig(
        System.getenv("BLASTO_CORE_URL"), System.getenv("BLASTO_INTAKE_KEY")));
}

@Bean
com.blastoinc.sdk.spring.BlastoFilter intakeFilter(BlastoClient client) {
    return new com.blastoinc.sdk.spring.BlastoFilter(client);
}
~~~

The filter observes exceptions and server errors. For controller-level handling you can instead
`@Import(com.blastoinc.sdk.spring.BlastoExceptionHandler.class)`. The advice reports and rethrows the original
exception so the application's resolvers can handle it. Combining both may produce duplicate reports.

### Ktor 2.3

In the application's module, install the plugin before routing. The plugin observes failed calls and completed 5xx responses.

~~~kotlin
import com.blastoinc.sdk.BlastoClient
import com.blastoinc.sdk.BlastoConfig
import com.blastoinc.sdk.ktor.BlastoKtorPlugin
import io.ktor.server.application.*

fun Application.module() {
    val intake = BlastoClient(BlastoConfig(
        System.getenv("BLASTO_CORE_URL"), System.getenv("BLASTO_INTAKE_KEY")))
    install(BlastoKtorPlugin) { client = intake }
    // Register application routes here.
}
~~~

### Quarkus with Jakarta REST

Provide a CDI producer for the client. Use `jakarta.enterprise.inject.Produces` and `jakarta.inject.Singleton`.
Ensure Quarkus indexes the SDK JAR by adding these entries in `application.properties` when necessary.

~~~properties
quarkus.index-dependency.blasto.group-id=com.blastoinc
quarkus.index-dependency.blasto.artifact-id=blasto-sdk
~~~

~~~java
@Singleton
public class IntakeProducer {
    @Produces @Singleton
    BlastoClient client() {
        return new BlastoClient(new BlastoConfig(
            System.getenv("BLASTO_CORE_URL"), System.getenv("BLASTO_INTAKE_KEY")));
    }
}
~~~

The `com.blastoinc.sdk.quarkus` providers include a `BlastoFilter` for 5xx responses and
`BlastoExceptionMapper` for exceptions. The mapper preserves a `WebApplicationException` response
and returns an empty 500 for other failures. Review precedence if you have a catch-all mapper already.

## 4. Test

Run `gradle --offline -p offline test` from `packages/jvm` for the dependency-free Java contracts.
Run `mvn -o test` with a populated Maven cache for all JUnit 5 tests including Ktor, Spring and Quarkus.
Inject `new BlastoClient(config, (request, json) -> 202)` for a local test. Change the status to 503
and verify the future resolves to false. If a framework class is missing, check that the app provides the matching Jakarta or Ktor version.
