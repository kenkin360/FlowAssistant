var ExecuteScript=Function.extend(Object, function () {
	var _=this(ExecuteScript);
	ExecuteScript=_[ExecuteScript];

	function ExecuteScript($that) {
		_['base'].apply(this, arguments);
		let frame=document.createElement('iframe');
		frame.style.display='none';
		document.body.append(frame);
		let $this=_(this);
		$this.m_this=$that;
		$this.m_frame=frame;
		frame.contentWindow.addEventListener('error', (event) => {
			event.preventDefault();
			Diagnostics.Capture.Record('error', ['ExecuteScript error:', event.error??event.message]);
		});
		frame.contentWindow.addEventListener('unhandledrejection', (event) => {
			event.preventDefault();
			Diagnostics.Capture.Record('error', ['ExecuteScript unhandled rejection:', event.reason]);
		});
	}

	_['public'].Run=function (args) {
		let code=args?.code??args?.source??args?.script;
		if ((Object.prototype.toString.call(code)!=='[object String]')||(code.trim().length===0)) {
			return {success: false, error: 'No code provided.'};
		}
		try {
			let execute=new (_(this).m_frame.contentWindow.Function)('args', code);
			let result=execute.call(_(this).m_this, args);
			return {success: true, result: result};
		}
		catch (error) {
			return {success: false, error: error?.message??String(error), stack: error?.stack};
		}
	};

	_['public'].RunAsync=async function (args) {
		let code=args?.code;
		try {
			let execute=new (_(this).m_frame.contentWindow.Function)('args', `
				let ctx=Object.create(args.context);
				ctx.plan=(...values) => args.context.plan(...values);
				ctx.next=(...values) => args.context.next(...values);
				ctx.invoke=(...values) => Promise.resolve(args.context.invoke(...values));
				ctx.say=(...values) => args.context.say(...values);
				ctx.log=(...values) => args.context.log(...values);
				return (async function (ctx) {
				${code}
				}).call(this, ctx);
			`);
			let result=await execute.call(_(this).m_this, args);
			return {success: true, result: result};
		}
		catch (error) {
			return {success: false, error: error?.message??String(error), stack: error?.stack};
		}
	};

	_['public'].Dispose=function () {
		_(this).m_frame.remove();
		_(this).m_frame=null;
		_(this).m_this=null;
	};

	_['protected'].m_this=null;
	_['protected'].m_frame=null;

	ExecuteScript.Default=new ExecuteScript(globalThis);
	ExecuteScript.Run=ExecuteScript.Default.Run.bind(ExecuteScript.Default);
	ExecuteScript.Run.Description='Execute JavaScript synchronously in an iframe. Arguments: code, source, or script (string). Access the application through this and use return to expose a result.';
	ExecuteScript.RunAsync=ExecuteScript.Default.RunAsync.bind(ExecuteScript.Default);
	ExecuteScript.Dispose=function () {
		ExecuteScript.Default.Dispose();
	};
});
