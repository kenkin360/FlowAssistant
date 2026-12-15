var Diagnostics=Function.extend(Object, function () {
	var _=this(Diagnostics);
	Diagnostics=_[Diagnostics];

	function Diagnostics() {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_root=null;
		$this.m_modal=null;
		$this.m_output=null;
		$this.m_unsubscribe=null;
	}

	_['public'].Mount=function (host) {
		let root=document.createElement('div');
		root.className='ca-diagnostics-host';
		(root.style).cssText='position:fixed;inset:0;pointer-events:none;z-index:200';
		host.appendChild(root);
		_(this).m_root=root;
		_(this).m_unsubscribe=(Diagnostics.Debugger).Subscribe((uncaught) => {
			if (true===uncaught) {
				this.Open();
			}
			else {
				this.Update();
			}
		});
		if (true===(Diagnostics.Debugger).HasUncaught()) {
			this.Open();
		}
	};

	_['public'].Open=function () {
		let $this=_(this);
		if (null!==$this.m_modal) {
			this.Update();
			return;
		}
		let modal=new Modal('Debug', 300, () => {}, () => this.Close(), () => this.Center());
		let content=modal.Mount($this.m_root);
		(content.style).cssText='height:100%;overflow:auto;padding:12px;background:#090e19;color:#e5e7eb';
		let output=document.createElement('pre');
		(output.style).cssText='margin:0;font:12px/1.5 monospace;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text';
		content.appendChild(output);
		$this.m_modal=modal;
		$this.m_output=output;
		modal.SetZIndex(200);
		this.Center();
		this.Update();
	};

	_['public'].Center=function () {
		let width=Math.min(700, window.innerWidth);
		let height=Math.min(450, window.innerHeight);
		(_(this).m_modal).SetBounds((window.innerWidth-width)/2, (window.innerHeight-height)/2, width, height);
	};

	_['public'].Toggle=function () {
		if (null===_(this).m_modal) {
			this.Open();
		}
		else {
			this.Close();
		}
	};

	_['public'].Close=function () {
		(_(this).m_modal)?.Dispose();
		_(this).m_modal=null;
		_(this).m_output=null;
	};

	_['public'].Update=function () {
		let output=_(this).m_output;
		if (null!==output) {
			output.textContent=(Diagnostics.Debugger).GetEntries().join('\n\n');
			(output.parentNode).scrollTop=(output.parentNode).scrollHeight;
		}
	};

	_['public'].Dispose=function () {
		this.Close();
		_(this).m_unsubscribe?.();
		(_(this).m_root)?.remove();
		_(this).m_root=null;
	};

	_['protected'].m_root=null;
	_['protected'].m_modal=null;
	_['protected'].m_output=null;
	_['protected'].m_unsubscribe=null;

	Diagnostics.Debugger=new Debugger();
	(Diagnostics.Debugger).Install();
});
