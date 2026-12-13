var ViewBase=Function.extend(React.Component, function () {
	var _=this(ViewBase);
	ViewBase=_[ViewBase];

	function ViewBase(props) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_root=null;
		$this.m_unsubscribe=null;
		$this.m_layout=null;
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

	_['public'].HandleClick=function () {
	};

	_['public'].HandleKeyDown=function () {
	};

	_['public'].Update=function () {
	};

	_['public'].Dispose=function () {
	};

	_['public'].componentDidMount=function () {
		let $this=_(this);
		if (null!=$this.m_root) {
			$this.m_root.onclick=(event) => {
				try {
					Promise.resolve(this.HandleClick(event, this.props.Workspace)).catch((error) => ThrowHelper.Report(error, 'UI event failed:'));
				}
				catch (error) {
					ThrowHelper.Report(error, 'UI event failed:');
				}
			};
			$this.m_root.onkeydown=(event) => {
				try {
					Promise.resolve(this.HandleKeyDown(event, this.props.Workspace)).catch((error) => ThrowHelper.Report(error, 'UI event failed:'));
				}
				catch (error) {
					ThrowHelper.Report(error, 'UI event failed:');
				}
			};
		}
		if (undefined!==this.props.Workspace) {
			$this.m_unsubscribe=this.props.Workspace.Subscribe(() => this.Update(this.props.Workspace, this.props.Text, this.props.Locale));
			this.Update(this.props.Workspace, this.props.Text, this.props.Locale);
		}
	};

	_['public'].componentDidUpdate=function () {
		if (undefined!==this.props.Workspace) {
			this.Update(this.props.Workspace, this.props.Text, this.props.Locale);
		}
	};

	_['public'].componentWillUnmount=function () {
		let $this=_(this);
		if (null!=$this.m_root) {
			$this.m_root.onclick=$this.m_root.onkeydown=null;
		}
		$this.Dispose();
		$this.m_unsubscribe?.();
	};

	_['public'].render=function () {
		let $this=_(this);
		let layout=this.LocalizeLayout(this.GetLayout(), this.props.Text);
		if ((null===$this.m_layout)||($this.m_layout.__html!==layout)) {
			$this.m_layout={__html:layout};
		}
		return React.createElement('div', {
			ref:(element) => _(this).m_root=element
			, className:'ca-modal-content'
			, dangerouslySetInnerHTML:$this.m_layout
		});
	};

	_['protected'].m_root=null;
	_['protected'].m_unsubscribe=null;
	_['protected'].m_layout=null;
});
