// @ts-nocheck
import './Function.extend.js';
import React from 'react';
import { Flow } from 'flow-sdk';
import { Resource } from './Resource.js';

String.IsNullOrEmpty=function (value) {
	return (null==value)||(''===value);
};

var App=Function.extend(React.Component, function () {
	var _=this(App);
	App=_[App];

	function App(props) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_workspace=null;
		$this.m_diagnostics=null;
		$this.m_debugSubscription=null;
		$this.m_error=null;
		$this.m_loading=false;
		$this.m_progress={File:'TypeLoader.js', Completed:0, Total:0};
		$this.m_reload=() => _(this).Load(this);
	}

	_['public'].componentDidMount=function () {
		try {
			Object.assign(globalThis, {React, Flow, Resource});
			_(this).Load(this);
		}
		catch (error) {
			let $this=_(this);
			$this.m_error=error;
			$this.m_loading=false;
			if (typeof ThrowHelper!=='undefined') {
				(ThrowHelper.Log).call(Debugger.Default, error);
			}
			this.forceUpdate();
		}
	};

	_['public'].componentDidCatch=function (error) {
		let $this=_(this);
		$this.m_loading=false;
		($this.m_workspace)?.Dispose();
		$this.m_workspace=null;
		$this.m_error=error;
		if (typeof ThrowHelper!=='undefined') {
			(ThrowHelper.Log).call(Debugger.Default, error);
		}
		try {
			this.forceUpdate();
		}
		catch (renderError) {
			if (typeof ThrowHelper!=='undefined') {
				(ThrowHelper.Log).call(Debugger.Default, renderError);
			}
		}
	};

	_['protected'].Load=function (component) {
		let $this=_(component);
		if (true===$this.m_loading) {
			return;
		}
		try {
			$this.m_loading=true;
			$this.m_error=null;
			$this.m_progress={File:'TypeLoader.js', Completed:0, Total:0};
			component.forceUpdate();
			(Resource.Module).CreateAsync('TypeLoader', 'https://esm.sh/gh/kenkin360/FlowAssistant/TypeLoader.js?raw')
				.then(() => _(component).FinishLoad(component))
				.catch((error) => _(component).FailLoad(component, error));
		}
		catch (error) {
			_(component).FailLoad(component, error);
		}
	};

	_['protected'].FinishLoad=async function (component) {
		let $this=_(component);
		$this.m_progress={File:'TypeLoader.js', Completed:1, Total:0};
		component.forceUpdate();
		let module=await (TypeLoader.Default).Install({name:'Bundle', url:'https://esm.sh/gh/kenkin360/FlowAssistant/Bundle.js?raw'});
		let bundle=module.GetValue();
		$this.m_progress={File:'Bundle.js', Completed:2, Total:(bundle.Config).length+2};
		component.forceUpdate();
		let loaded=await bundle.LoadAsync((progress) => _(component).UpdateProgress(component, progress));
		await (TypeLoader.Default).Install({name:'ExecuteScript', url:bundle.SourceUrl('extensions/ExecuteScript.js')});
		await _(component).LoadTranslation();
		await _(component).LoadSources(loaded);
		$this.m_loading=false;
		$this.m_workspace=new loaded.Workspace($this.m_diagnostics);
		$this.m_diagnostics=null;
		$this.m_debugSubscription?.();
		$this.m_debugSubscription=null;
		($this.m_workspace).Mount(document.body);
		component.forceUpdate();
	};

	_['protected'].UpdateProgress=function (component, progress) {
		_(component).m_progress=progress;
		if (progress.Key==='Modal') {
			_(component).WatchDebugger(progress.Value);
		}
		component.forceUpdate();
	};

	_['protected'].WatchDebugger=function (value) {
		let $this=_(this);
		if ((null==value)||(null!==$this.m_debugSubscription)) {
			return;
		}
		$this.m_debugSubscription=(Debugger.Default).Subscribe((event) => {
			if (event.detail[2]==='uncaught') {
				$this.OpenDiagnostics();
			}
		});
		if (true===(Debugger.Default).GetEntries().some((entry) => entry[2]==='uncaught')) {
			$this.OpenDiagnostics();
		}
	};

	_['protected'].OpenDiagnostics=function () {
		let $this=_(this);
		if (null===$this.m_diagnostics) {
			$this.m_diagnostics=new Diagnostics(Debugger.Default);
			($this.m_diagnostics).Mount(document.body);
		}
		($this.m_diagnostics).Open();
	};

	_['protected'].LoadTranslation=async function () {
		try {
			let locale=navigator.language??'en';
			await DisplayText.CreateAsync(/^en(?:-|$)/i.test(locale)?'en':locale);
		}
		catch (error) {
			(ThrowHelper.Log).call(Debugger.Default, error);
		}
	};

	_['protected'].LoadSources=async function (loaded) {
		try {
			let sources=await (loaded.SourceHelper).Parse(import.meta.url);
			for (let [name, source] of sources) {
				_(this).RegisterSource(name, source);
			}
		}
		catch (error) {
			(ThrowHelper.Log).call(Debugger.Default, error);
		}
	};

	_['protected'].RegisterSource=function (name, source) {
		if ((name==='Resource')||(name.split('/').at(-1)==='Resource.js')) {
			((Resource.Module).Default).SetSource(source);
		}
		else {
			((Resource.Module).Default).AddSource(name, source);
		}
	};

	_['protected'].FailLoad=function (component, error) {
		let $this=_(component);
		$this.m_loading=false;
		($this.m_workspace)?.Dispose();
		$this.m_workspace=null;
		$this.m_error=error;
		if (typeof ThrowHelper!=='undefined') {
			(ThrowHelper.Log).call(Debugger.Default, error);
		}
		try {
			component.forceUpdate();
		}
		catch (renderError) {
			if (typeof ThrowHelper!=='undefined') {
				(ThrowHelper.Log).call(Debugger.Default, renderError);
			}
		}
	};

	_['public'].render=function () {
		let $this=_(this);
		let content;
		if (null!=$this.m_workspace) {
			return null;
		}
		else {
			let text=key => 'undefined'===typeof DisplayText?undefined:DisplayText.GetText(navigator.language??'en', key);
			let progress=$this.m_progress;
			let percent=0<progress.Total?Math.round(progress.Completed*100/progress.Total):0;
			content=React.createElement('div', {style: {position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#090e19', color: '#e5e7eb', fontFamily: 'system-ui, sans-serif'}}
				, React.createElement('div', {style: {width: 360, maxWidth: '85vw'}}
					, React.createElement('h2', null, 'FlowAssistant')
					, React.createElement('div', {style: {fontSize: 12, marginBottom: 8}}, null!=$this.m_error?String(($this.m_error).message??$this.m_error):String.IsNullOrEmpty(progress.File)?text('loading'):progress.File)
					, React.createElement('div', {role: 'progressbar', 'aria-valuenow': progress.Completed, 'aria-valuemin': 0, 'aria-valuemax': progress.Total, style: {height: 5, background: '#263248', borderRadius: 5}}
						, React.createElement('div', {style: {height: '100%', width: percent+'%', background: '#6959ff', borderRadius: 5}}))
					, React.createElement('div', {style: {fontSize: 11, marginTop: 6, textAlign: 'right'}}, `${progress.Completed} / ${progress.Total}`)
					, null!=$this.m_error?React.createElement('button', {type: 'button', onClick: $this.m_reload, style: {marginTop: 12, padding: '7px 14px'}}, text('reload')??'↻'):null));
		}
		return content;
	};

	_['public'].componentWillUnmount=function () {
		(_(this).m_workspace)?.Dispose();
		(_(this).m_debugSubscription)?.();
		(_(this).m_diagnostics)?.Dispose();
	};

	_['protected'].m_workspace=null;
	_['protected'].m_diagnostics=null;
	_['protected'].m_debugSubscription=null;
	_['protected'].m_error=null;
	_['protected'].m_loading=false;
	_['protected'].m_progress=null;
	_['protected'].m_reload=null;
});

export default App;
