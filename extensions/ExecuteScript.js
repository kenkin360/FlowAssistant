var ExecuteScript=Function.extend(Object, function () {
	var _=this(ExecuteScript);
	ExecuteScript=_[ExecuteScript];

	function ExecuteScript($that) {
		_['base'].apply(this, arguments);
		let frame=document.createElement('iframe');
		(frame.style).display='none';
		(document.body).append(frame);
		let $this=_(this);
		$this.m_this=$that;
		$this.m_frame=frame;
		Diagnostics.Install(frame.contentWindow);
	}

	_['public'].Run=function (args) {
		let code=args?.code??args?.source??args?.script;
		if ((((Object.prototype).toString).call(code)!=='[object String]')||(code.trim().length===0)) {
			return {success: false, error: 'No code provided.'};
		}
		try {
			let $this=_(this);
			let execute=new ((($this.m_frame).contentWindow).Function)('args', `with(this) {\n${code}\n}`);
			let result=execute.call($this.m_this, args);
			return {success: true, result: result};
		}
		catch (error) {
			ThrowHelper.Report(error, 'scriptError');
			return {success: false, error: Diagnostics.GetMessage(error)};
		}
	};

	_['public'].Dispose=function () {
		(_(this).m_frame).remove();
		_(this).m_frame=null;
		_(this).m_this=null;
	};

	_['protected'].m_this=null;
	_['protected'].m_frame=null;

	ExecuteScript.Default=new ExecuteScript(globalThis);
	ExecuteScript.Run=((ExecuteScript.Default).Run).bind(ExecuteScript.Default);
	(ExecuteScript.Run).Description='Execute JavaScript synchronously in an iframe. Arguments: code, source, or script (string). Loaded types and the outer globalThis are available by name; use return to expose a result.';
	ExecuteScript.Dispose=function () {
		(ExecuteScript.Default).Dispose();
	};
});
