var ViewBase=Function.extend(Object, function () {
	var _=this(ViewBase);
	ViewBase=_[ViewBase];

	function ViewBase(workspace) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_root=null;
		$this.m_unsubscribe=null;
		this.Workspace=workspace;
		this.Id=crypto.randomUUID();
		this.Modal=null;
	}

	_['public'].GetLayout=function () {
		return '';
	};

	_['public'].LocalizeLayout=function (layout, text) {
		if (undefined===text) {
			return layout;
		}
		let root=document.createElement('div');
		root.innerHTML=layout;
		for (let node of root.querySelectorAll('[data-i18n]')) {
			let translated=text(node.dataset.i18n);
			if (node.dataset.i18n!==translated) {
				node.textContent=translated;
			}
		}
		for (let node of root.querySelectorAll('[data-i18n-placeholder]')) {
			let translated=text(node.dataset.i18nPlaceholder);
			if (node.dataset.i18nPlaceholder!==translated) {
				node.setAttribute('placeholder', translated);
			}
		}
		return root.innerHTML;
	};

	_['public'].Node=function (role) {
		return _(this).m_root?.querySelector(`[data-role="${role}"]`);
	};

	_['public'].GetDebugger=function () {
		return (this.Workspace).GetDebugger();
	};

	_['public'].HandleClick=function () {
	};

	_['public'].HandleKeyDown=function () {
	};

	_['public'].Update=function () {
	};

	_['public'].Dispose=function () {
	};

	_['public'].Subscribe=function () {
	};

	_['public'].Mount=function (parent) {
		let $this=_(this);
		let root=document.createElement('div');
		root.className='ca-modal-content';
		root.innerHTML=this.LocalizeLayout(this.GetLayout(), (key) => this.Workspace.Text(key));
		parent.appendChild(root);
		$this.m_root=root;
		root.onclick=(event) => {
			try {
				Promise.resolve(this.HandleClick(event, this.Workspace)).catch((error) => ThrowHelper.Report(error, 'uiEventFailed', undefined, this.GetDebugger()));
			}
			catch (error) {
				ThrowHelper.Report(error, 'uiEventFailed', undefined, this.GetDebugger());
			}
		};
		root.onkeydown=(event) => {
			try {
				Promise.resolve(this.HandleKeyDown(event, this.Workspace)).catch((error) => ThrowHelper.Report(error, 'uiEventFailed', undefined, this.GetDebugger()));
			}
			catch (error) {
				ThrowHelper.Report(error, 'uiEventFailed', undefined, this.GetDebugger());
			}
		};
		this.Subscribe();
		this.Update(this.Workspace, (key) => this.Workspace.Text(key), this.Workspace.GetLocale());
	};

	_['public'].Unmount=function () {
		let $this=_(this);
		$this.Dispose();
		$this.m_unsubscribe?.();
		if (null!=$this.m_root) {
			$this.m_root.onclick=$this.m_root.onkeydown=null;
			$this.m_root.remove();
			$this.m_root=null;
		}
	};

	_['public'].Workspace=null;
	_['public'].Id=null;
	_['public'].Modal=null;
	_['protected'].m_root=null;
	_['protected'].m_unsubscribe=null;
});
