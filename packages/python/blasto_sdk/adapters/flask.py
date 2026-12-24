class Blasto:
    def __init__(self, app=None, *, client):
        self.client = client
        if app is not None:
            self.init_app(app)

    def init_app(self, app, *, signal=None, errorhandler=None):
        if errorhandler is not None:
            def handle(error):
                self.client.capture_exception(error)
                return errorhandler(error)

            app.register_error_handler(Exception, handle)
        else:
            if signal is None:
                from flask import got_request_exception
                signal = got_request_exception
            signal.connect(self.on_exception, sender=app, weak=False)
        app.extensions["blasto"] = self

    def on_exception(self, sender, exception, **kwargs):
        self.client.capture_exception(exception)
