var ExecuteScript=Function.extend(Object, function () {
	var _=this(ExecuteScript);
	ExecuteScript=_[ExecuteScript];

	function ExecuteScript() {
		_['base'].apply(this, arguments);
	}

	_['public'].Run=async function (args) {
		let code=args?.code??args?.source??args?.script;
		if ((typeof code!=='string')||(code.trim().length===0)) {
			return {success: false, error: 'No code provided.'};
		}
		try {
			let execute=new Function('args', `return (async function () {
${code}
}).call(this);`);
			let result=await execute.call(this, args);
			return {success: true, result: result};
		}
		catch (error) {
			return {success: false, error: error?.message??String(error), stack: error?.stack};
		}
	};

	ExecuteScript.Default=new ExecuteScript();
	ExecuteScript.Run=ExecuteScript.Default.Run.bind(ExecuteScript.Default);
	ExecuteScript.Run.Description='Execute JavaScript. Arguments: code, source, or script (string). Use return to expose a result and await asynchronous operations.';
});
