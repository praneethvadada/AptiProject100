// Loaded into the web server's process (NODE_OPTIONS in the Dockerfile) before Next.js starts.
// Next.js does not tell a page which address a request really came from: X-Forwarded-For can be typed by the visitor when nothing
// sits in front of this server. This records the connection's own address on every request, replacing anything the visitor sent.
const http = require('http');

const emit = http.Server.prototype.emit;
http.Server.prototype.emit = function emitWithAddress(event, req, ...rest) {
  if (event === 'request' || event === 'upgrade') req.headers['x-socket-address'] = req.socket.remoteAddress || '';
  return emit.call(this, event, req, ...rest);
};
