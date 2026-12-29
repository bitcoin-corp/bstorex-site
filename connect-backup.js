// If the shared connector (connect.bwalletx.com) didn't load, use this site's own copy, so Connect never disappears.
// Must come straight after the connector's script tag, and before anything that uses it.
if (!window.bWalletXConnect) document.write('<script src="/vendor/bwalletx-connect/bwalletx-connect-0.9.9.global.js" integrity="sha384-q+y1oxhQZ3tjq55o7EEntM7ja90V3UAP2X8M/eKXcAgk627rObQYT/KMnyMoABVL"><\/script>');
