// @ts-nocheck
import './Function.extend.js';
import React from 'react';
import { Flow } from 'flow-sdk';
import { Resource } from './Resource.js';

var App=Function.extend(React.Component, function () {
	var _=this(App);
	App=_[App];

	function App(props) {
		_['base'].apply(this, arguments);
		let $this=_(this);
		$this.m_renderer=null;
		$this.m_modules=null;
		$this.m_diagnostics=null;
		$this.m_diagnosticsReady=false;
		$this.m_error=null;
		$this.m_loading=false;
		$this.m_progress={File:'Modules.js', Completed:0, Total:0};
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
				ThrowHelper.Report(error);
			}
			this.forceUpdate();
		}
	};

	_['public'].componentDidCatch=function (error) {
		let $this=_(this);
		$this.m_loading=false;
		$this.m_renderer=null;
		$this.m_error=error;
		if (typeof ThrowHelper!=='undefined') {
			ThrowHelper.Report(error);
		}
		try {
			this.forceUpdate();
		}
		catch (renderError) {
			if (typeof ThrowHelper!=='undefined') {
				ThrowHelper.Report(renderError, 'Unable to display the render failure:');
			}
		}
	};

	_['protected'].Load=function (component) {
		let $this=_(component);
		if (true===$this.m_loading) {
			return;
		}
		let fail=(error) => {
			$this.m_loading=false;
			$this.m_renderer=null;
			$this.m_error=error;
			if (typeof ThrowHelper!=='undefined') {
				ThrowHelper.Report(error);
			}
			try {
				component.forceUpdate();
			}
			catch (renderError) {
				if (typeof ThrowHelper!=='undefined') {
					ThrowHelper.Report(renderError, 'Unable to display the load failure:');
				}
			}
		};
		try {
			$this.m_loading=true;
			$this.m_error=null;
			$this.m_progress={File:'Modules.js', Completed:0, Total:0};
			component.forceUpdate();
			Resource.Module.CreateAsync('Modules', 'https://esm.sh/gh/kenkin360/FlowAssistant/Modules.js?raw').then(async (resource) => {
				$this.m_modules=resource.GetValue().Default;
				$this.m_modules.Register('Modules', $this.m_modules);
				$this.m_progress={File:'Modules.js', Completed:1, Total:0};
				component.forceUpdate();
				await $this.m_modules.InstallAsync({name:'Bundle', source:'https://esm.sh/gh/kenkin360/FlowAssistant/Bundle.js?raw'});
				let bundle=$this.m_modules.Get('Bundle');
				$this.m_progress={File:'Bundle.js', Completed:2, Total:bundle.Config.length+2};
				component.forceUpdate();
				let loaded=await bundle.LoadAsync($this.m_modules, (progress) => {
					$this.m_progress=progress;
					if ((progress.Key==='Modal')&&(null!=progress.Value)) {
						$this.m_diagnosticsReady=true;
					}
					component.forceUpdate();
				});
				try {
					let locale=navigator.language??'en';
					await loaded.DisplayText.GetInstance(/^en(?:-|$)/i.test(locale)?'en':locale);
				}
				catch (error) {
					ThrowHelper.Report(error, 'Translation failed:');
				}
				try {
					let sources=await loaded.SourceHelper.Parse(import.meta.url);
					for (let [name, source] of sources) {
						if ((name==='Resource')||(name.split('/').at(-1)==='Resource.js')) {
							Resource.Module.Default.SetSource(source);
						}
						else {
							Resource.Module.Default.AddSource(name, source);
						}
					}
				}
				catch (error) {
					ThrowHelper.Report(error, 'Unable to read compiled source:');
				}
				await loaded.Workspace.Load($this.m_modules);
				$this.m_loading=false;
				$this.m_renderer=loaded.Workspace;
				component.forceUpdate();
			}).catch((error) => fail(error));
		}
		catch (error) {
			fail(error);
		}
	};

	_['public'].render=function () {
		let $this=_(this);
		let content;
		if (null!=$this.m_renderer) {
			content=React.createElement($this.m_renderer, {...this.props, Diagnostics:$this.m_diagnostics, Modules:$this.m_modules});
		}
		else {
			let progress=$this.m_progress;
			let percent=0<progress.Total?Math.round(progress.Completed*100/progress.Total):0;
			content=React.createElement('div', {style: {position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', background: '#090e19', color: '#e5e7eb', fontFamily: 'system-ui, sans-serif'}}
				, React.createElement('div', {style: {width: 360, maxWidth: '85vw'}}
					, React.createElement('h2', null, 'FlowAssistant')
					, React.createElement('div', {style: {fontSize: 12, marginBottom: 8}}, null!=$this.m_error?String($this.m_error.message??$this.m_error):''===progress.File?'Loading…':progress.File)
					, React.createElement('div', {role: 'progressbar', 'aria-valuenow': progress.Completed, 'aria-valuemin': 0, 'aria-valuemax': progress.Total, style: {height: 5, background: '#263248', borderRadius: 5}}
						, React.createElement('div', {style: {height: '100%', width: percent+'%', background: '#6959ff', borderRadius: 5}}))
					, React.createElement('div', {style: {fontSize: 11, marginTop: 6, textAlign: 'right'}}, `${progress.Completed} / ${progress.Total}`)
					, null!=$this.m_error?React.createElement('button', {type: 'button', onClick: $this.m_reload, style: {marginTop: 12, padding: '7px 14px'}}, 'Reload'):null));
		}
		return React.createElement(React.Fragment, null, content, true===$this.m_diagnosticsReady?
			React.createElement('div', {className:'ca-app ca-diagnostics-host', style:{position:'fixed', inset:0, width:'100%', height:'100%', background:'transparent', pointerEvents:'none', zIndex:200}}
				, React.createElement(Diagnostics, {ref:(renderer) => $this.m_diagnostics=renderer})):null);
	};

	_['protected'].m_renderer=null;
	_['protected'].m_modules=null;
	_['protected'].m_diagnostics=null;
	_['protected'].m_diagnosticsReady=false;
	_['protected'].m_error=null;
	_['protected'].m_loading=false;
	_['protected'].m_progress=null;
	_['protected'].m_reload=null;
});

export default App;
