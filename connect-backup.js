// If the shared connector (connect.bwalletx.com) didn't load, use this site's own copy, so Connect never disappears.
// Must come straight after the connector's script tag, and before anything that uses it.
if (!window.bWalletXConnect) document.write('<script src="/vendor/bwalletx-connect/bwalletx-connect-0.9.6.global.js" integrity="sha384-JrKn6rkN1OZdks1REhAFsoneBi8zSLiwgQm3P+s6CSuhhu5HPenFkKMbSnUS8FPU"><\/script>');
