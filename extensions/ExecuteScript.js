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
			Diagnostics.Capture.Uncaught('ExecuteScript uncaught error:', event.error??event.message);
		});
		frame.contentWindow.addEventListener('unhandledrejection', (event) => {
			Diagnostics.Capture.Uncaught('ExecuteScript unhandled rejection:', event.reason);
		});
	}

	_['public'].Run=function (args) {
		let code=args?.code??args?.source??args?.script;
		if ((Object.prototype.toString.call(code)!=='[object String]')||(code.trim().length===0)) {
			return {success: false, error: 'No code provided.'};
		}
		try {
			let $this=_(this);
			let names=['args', 'globalThis', 'Function'];
			let values=[args, $this.m_this, $this.m_this.Function];
			let known=new Set(names);
			for (let module of Resource.Module.Default.GetInstances()) {
				let name=module.GetName();
				if ((true!==module.IsLoaded())
					|| (true===known.has(name))
					|| (false===/^[A-Za-z_$][\w$]*$/.test(name))) {
					continue;
				}
				known.add(name);
				names.push(name);
				values.push($this.m_this[name]);
			}
			let execute=new ($this.m_frame.contentWindow.Function)(...names, code);
			let result=execute.apply($this.m_this, values);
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
	ExecuteScript.Run.Description='Execute JavaScript synchronously in an iframe. Arguments: code, source, or script (string). Loaded types and the outer globalThis are available by name; use return to expose a result.';
	ExecuteScript.Dispose=function () {
		ExecuteScript.Default.Dispose();
	};
});
