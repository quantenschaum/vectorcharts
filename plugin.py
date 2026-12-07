import json
import os
import sys
import tempfile
import threading
import traceback
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, datetime
from email.utils import parsedate_to_datetime
from time import sleep, time

__version__ = "dev"

sys.path.insert(0, os.path.dirname(__file__))


try:
    from rich import print
except ImportError:
    pass

DEV = os.getenv("DEV", "").lower() in {"1", "true", "on", "yes"}
log = print if DEV else lambda *a: None


def exception(e):
    log(e, traceback.format_exc())
    raise e


def validate_chart_layer_names():
    plugin_json = os.path.join(os.path.dirname(__file__), "plugin.json")
    with open(plugin_json, encoding="utf-8") as chart_file:
        charts = json.load(chart_file).get("charts", [])

    for chart in charts:
        layer_names = set()
        for layer in chart.get("layers", []):
            layer_name = layer.get("name")
            if not isinstance(layer_name, str) or not layer_name:
                continue
            if layer_name in layer_names:
                raise ValueError(
                    f"Duplicate layer name {layer_name!r} in chart {chart.get('name')!r}"
                )
            layer_names.add(layer_name)


try:
    from avnav_api import AVNApi
except ImportError:
    pass

CONFIG = [
    {
        "name": "foo",
        "description": "example",
        "type": "FLOAT",
        "default": 1,
        "rangeOrList": [0.1, 20.0],
    },
]


def slist(items):
    return ",".join(map(str, sorted(items)))


class Plugin:
    @classmethod
    def pluginInfo(cls):
        validate_chart_layer_names()
        return {
            "description": "vector charts based on maplibre",
            "version": __version__,
            "config": CONFIG,
            # "data": [
            #     {
            #         "path": PATH_PREFIX + "*",
            #         "description": "kalman filter data",
            #     },
            # ],
        }

    def __init__(self, api: AVNApi):
        self.api = api
        self.api.registerEditableParameters(CONFIG, self.changeParam)
        # self.api.registerRestart(self.stop)
        self.api.registerRequestHandler(self.handleApiRequest)
        self.update_lock = threading.Lock()
        self.saveAllConfig()
        self.use_gps = True
        log(self.api.getBaseUrl())

    def handleApiRequest(self, url, handler, args):
        log(url, args)
        if url == "update":
            values = args.get("url", [])
            update_url = (
                values[0]
                if isinstance(values, (list, tuple)) and len(values) == 1
                else values
            )
            actions = args.get("action", ["check"])
            action = (
                actions[0]
                if isinstance(actions, (list, tuple)) and len(actions) == 1
                else actions
            )
            if not isinstance(update_url, str) or not update_url:
                return {"status": "error", "message": "Missing update URL."}
            if action not in ("check", "download"):
                return {"status": "error", "message": "Invalid update action."}
            with self.update_lock:
                try:
                    if action == "check":
                        return self.checkUpdate(update_url)
                    return self.downloadUpdate(update_url)
                except urllib.error.HTTPError as e:
                    log(e, traceback.format_exc())
                    return {
                        "status": "error",
                        "message": f"Update server returned HTTP {e.code}.",
                    }
                except urllib.error.URLError as e:
                    log(e, traceback.format_exc())
                    return {
                        "status": "error",
                        "message": "Could not reach the update server.",
                    }
                except ValueError as e:
                    return {"status": "error", "message": str(e)}
                except Exception as e:  # noqa: BLE001
                    log(e, traceback.format_exc())
                    return {
                        "status": "error",
                        "message": "Update failed; check the plugin log.",
                    }

    def resolveUpdateTarget(self, configured_url: str):
        plugin_dir = os.path.realpath(os.path.dirname(os.path.abspath(__file__)))
        config_path = os.path.join(plugin_dir, "plugin.json")
        with open(config_path, encoding="utf-8") as f:
            plugin_config = json.load(f)
        configured_urls = {
            layer.get("update")
            for chart in plugin_config.get("charts", [])
            for layer in chart.get("layers", [])
            if isinstance(layer, dict) and isinstance(layer.get("update"), str)
        }
        if configured_url not in configured_urls:
            raise ValueError("This update URL is not configured by the plugin.")

        parsed = urllib.parse.urlsplit(configured_url)
        if parsed.scheme != "https" or not parsed.netloc:
            raise ValueError("Update URLs must use HTTPS.")
        relative_destination = urllib.parse.unquote(parsed.fragment)
        if relative_destination:
            if relative_destination.startswith("/") or "\\" in relative_destination:
                raise ValueError("The update destination must be a relative path.")
            path_parts = relative_destination.split("/")
            if any(part in ("", ".", "..") for part in path_parts):
                raise ValueError("The update destination must be a relative path.")
        else:
            relative_destination = urllib.parse.unquote(os.path.basename(parsed.path))
            if not relative_destination or relative_destination in (".", ".."):
                raise ValueError("The update URL has no destination filename.")

        target_path = os.path.realpath(os.path.join(plugin_dir, relative_destination))
        if os.path.commonpath((plugin_dir, target_path)) != plugin_dir:
            raise ValueError(
                "The update destination must be inside the plugin directory."
            )
        request_url = urllib.parse.urlunsplit(parsed._replace(fragment=""))
        return request_url, target_path

    def formatUtcDate(self, timestamp: float):
        return datetime.fromtimestamp(timestamp, UTC).strftime("%Y-%m-%d")

    def getRemoteMetadata(self, request_url: str):
        head_request = urllib.request.Request(request_url, method="HEAD")
        with urllib.request.urlopen(head_request, timeout=10) as response:
            last_modified = response.headers.get("Last-Modified")
            content_length = response.headers.get("Content-Length")
        remote_time = None
        if last_modified:
            try:
                remote_time = parsedate_to_datetime(last_modified).timestamp()
            except (TypeError, ValueError, OverflowError):
                pass
        try:
            size_bytes = int(content_length) if content_length is not None else None
            if size_bytes is not None and size_bytes < 0:
                size_bytes = None
        except ValueError:
            size_bytes = None
        return remote_time, size_bytes

    def checkUpdate(self, configured_url: str):
        request_url, target_path = self.resolveUpdateTarget(configured_url)
        try:
            local_stat = os.stat(target_path) if os.path.isfile(target_path) else None
        except FileNotFoundError:
            local_stat = None

        current_time = local_stat.st_mtime if local_stat else None
        current_size = local_stat.st_size if local_stat else None
        remote_time = None
        online_size = None
        remote_check_succeeded = True
        message = None
        try:
            remote_time, online_size = self.getRemoteMetadata(request_url)
        except urllib.error.HTTPError as e:
            remote_check_succeeded = False
            message = f"Update server returned HTTP {e.code}."
        except (urllib.error.URLError, TimeoutError) as e:
            remote_check_succeeded = False
            message = "Could not reach the update server."
            log(e, traceback.format_exc())

        present = local_stat is not None
        if local_stat is None:
            update_needed = True
            if remote_check_succeeded and remote_time is None:
                message = "No local chart file is installed. The update server did not provide a valid Last-Modified date."
            elif not message:
                message = "No local chart file is installed."
        elif not remote_check_succeeded:
            update_needed = None
        elif remote_time is None:
            update_needed = None
            message = "The update server did not provide a valid Last-Modified date."
        else:
            update_needed = remote_time > local_stat.st_mtime
            if update_needed:
                message = "A newer chart file is available."
            else:
                message = f"{os.path.basename(target_path)} is already up to date."

        return {
            "status": "ok",
            "present": present,
            "currentSizeBytes": current_size,
            "currentDate": self.formatUtcDate(current_time)
            if current_time is not None
            else None,
            "onlineSizeBytes": online_size,
            "onlineDate": self.formatUtcDate(remote_time)
            if remote_time is not None
            else None,
            "updateNeeded": update_needed,
            "remoteCheckSucceeded": remote_check_succeeded,
            "message": message,
        }

    def downloadUpdate(self, configured_url: str):
        request_url, target_path = self.resolveUpdateTarget(configured_url)
        local_exists = os.path.exists(target_path)
        remote_time = None
        size_bytes = None
        if local_exists:
            remote_time, size_bytes = self.getRemoteMetadata(request_url)
            if remote_time is None:
                raise ValueError(
                    "The update server did not provide a valid Last-Modified date."
                )
            if remote_time <= os.path.getmtime(target_path):
                current_date = self.formatUtcDate(os.path.getmtime(target_path))
                return {
                    "status": "ok",
                    "updated": False,
                    "available": False,
                    "sizeBytes": size_bytes,
                    "currentDate": current_date,
                    "message": f"{os.path.basename(target_path)} is already up to date ({current_date}).",
                }

        target_dir = os.path.dirname(target_path)
        os.makedirs(target_dir, exist_ok=True)
        get_request = urllib.request.Request(request_url)
        temp_fd, temp_path = tempfile.mkstemp(
            prefix=f".{os.path.basename(target_path)}.", suffix=".tmp", dir=target_dir
        )
        try:
            with (
                os.fdopen(temp_fd, "wb") as output,
                urllib.request.urlopen(get_request, timeout=120) as response,
            ):
                last_modified = response.headers.get("Last-Modified")
                content_length = response.headers.get("Content-Length")
                if remote_time is None and last_modified:
                    remote_time = parsedate_to_datetime(last_modified).timestamp()
                if size_bytes is None and content_length is not None:
                    try:
                        size_bytes = int(content_length)
                    except ValueError:
                        size_bytes = None
                for chunk in iter(lambda: response.read(1024 * 1024), b""):
                    output.write(chunk)
            if os.path.getsize(temp_path) == 0:
                raise ValueError("The update server returned an empty file.")
            os.chmod(temp_path, 0o644)
            installed_time = remote_time if remote_time is not None else time()
            os.utime(temp_path, (installed_time, installed_time))
            os.replace(temp_path, target_path)
        finally:
            if os.path.exists(temp_path):
                os.unlink(temp_path)

        details = []
        if remote_time is not None:
            details.append(self.formatUtcDate(remote_time))
        if size_bytes is not None:
            details.append(f"{size_bytes / 1000000:.1f} MB")
        metadata = f" ({', '.join(details)})" if details else ""
        return {
            "status": "ok",
            "updated": True,
            "available": False,
            "sizeBytes": size_bytes,
            "newDate": self.formatUtcDate(remote_time)
            if remote_time is not None
            else None,
            "message": f"Updated {os.path.basename(target_path)}{metadata}.",
        }

    def stop(self):
        log("[red]STOP")

    def getConfigValue(self, name):
        defaults = self.pluginInfo()["config"]
        for cf in defaults:
            if cf["name"] == name:
                return self.api.getConfigValue(name, cf.get("default"))
        return self.api.getConfigValue(name)

    def saveAllConfig(self):
        d = {}
        defaults = self.pluginInfo()["config"]
        for cf in defaults:
            v = self.getConfigValue(cf.get("name"))
            d.update({cf.get("name"): v})
        self.api.saveConfigValues(d)

    def changeConfig(self, newValues):
        self.api.saveConfigValues(newValues)

    def changeParam(self, param):
        self.api.saveConfigValues(param)
        self.read_config()

    def read_config(self):
        config = {}
        for c in CONFIG:
            name = c["name"]
            TYPES = {"FLOAT": float, "NUMBER": int, "BOOLEAN": lambda s: s == "True"}
            value = self.getConfigValue(name)
            value = TYPES.get(c.get("type"), str)(value)
            config[name] = value
        self.config = config
        self.config_changed = True

    def run(self):
        sleep(1)
        while not self.api.shouldStopMainThread():
            try:
                break
            except Exception as x:  # noqa: BLE001
                # Report and re-raise unexpected failures at the worker boundary.
                self.api.error(f"{x}")
                self.api.setStatus("ERROR", f"{x}")
                exception(x)
                sleep(5)
