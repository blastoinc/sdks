import XCTest
import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif
@testable import BlastoSDK

final class BlastoTests: XCTestCase {
    private enum Failure: Error { case offline }

    func testRoutesAndOptInAttachments() async throws {
        var requests = [URLRequest]()
        let client = BlastoClient(endpoint: "https://tenant/", intakeToken: "intake") { request, finish in
            requests.append(request)
            finish(202)
            finish(500)
        }
        let image = Data([137,80,78,71,13,10,26,10,0])
        let captured = await client.capture("leak@test.org", context: ["nested": [["cookie": "leak"]]])
        let bug = await client.submitBug(title: "example", description: "Bearer leak")
        let feature = await client.submitFeatureRequest(title: "ghp_leak", description: "text", png: image)
        XCTAssertTrue(captured && bug && feature)
        XCTAssertEqual(requests.compactMap { $0.url?.path },
                       ["telemetry", "bugs", "feature-requests"].map { "/api/intake/" + $0 })
        for (index, request) in requests.enumerated() {
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.value(forHTTPHeaderField: "Authorization"), "Bearer intake")
            let data = try XCTUnwrap(request.httpBody)
            let json = String(decoding: data, as: UTF8.self)
            XCTAssertFalse(json.contains("leak"))
            XCTAssertTrue(json.contains(PiiRedactor.mask))
            let body = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
            let attachments = body["attachments"] as? [[String: String]]
            XCTAssertEqual(attachments?.first?["dataBase64"], index == 2 ? image.base64EncodedString() : nil)
        }
    }

    func testRedaction() {
        for sample in ["123-45-6789", "4111 1111 1111 1111", "eyJabc.de.fg", "AKIAEXAMPLE",
                       "sk-example", "xai-example", "ghp_fake", "Bearer example", "a+b@test.org"] {
            XCTAssertEqual(PiiRedactor.redactString(sample), PiiRedactor.mask)
        }
        for key in ["password", "passwd", "secret", "token", "api_key", "apikey", "Authorization",
                    "cookie", "Set-Cookie", "credit_card", "ssn"] {
            XCTAssertEqual(PiiRedactor.redactHeaders([key: "bad"])[key], PiiRedactor.mask)
        }
    }

    func testFailuresAndTimeout() async {
        let senders: [BlastoTransport] = [
            { _, _ in throw Failure.offline }, { _, _ in },
            { _, finish in finish(302) }, { _, finish in finish(400) }, { _, finish in finish(503) }
        ]
        for sender in senders {
            let client = BlastoClient(endpoint: "https://tenant", intakeToken: "intake",
                                      timeout: 0.05, transport: sender)
            let ok = await client.captureError(Failure.offline)
            XCTAssertFalse(ok)
        }
        for token in ["sk-invalid", "bad\nvalue", ""] {
            let client = BlastoClient(endpoint: "https://tenant", intakeToken: token) { _, _ in XCTFail() }
            let ok = await client.capture("ignored")
            XCTAssertFalse(ok)
        }
        let client = BlastoClient(endpoint: "https://tenant", intakeToken: "intake") { _, _ in XCTFail() }
        let ok = await client.capture("ignored", context: ["bad": Double.nan])
        XCTAssertFalse(ok)
    }

    func testCrashBridge() {
        let sent = expectation(description: "caught Swift error")
        let client = BlastoClient(endpoint: "https://tenant", intakeToken: "intake") { _, finish in
            finish(204)
            sent.fulfill()
        }
        let handler = BlastoCrashHandler(client: client)
        #if !canImport(ObjectiveC)
        XCTAssertFalse(handler.install())
        #endif
        handler.capture(Failure.offline)
        wait(for: [sent], timeout: 3)
        handler.uninstall()
    }
}
